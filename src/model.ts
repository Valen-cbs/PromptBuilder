export type Block = {
  id: string;
  text: string;
} & ({ kind: 'static' } | { kind: 'variable'; name?: string });
export type Task = {
  id: string;
  title: string;
  description: string;
  content: PromptContent;
  favorite: boolean;
};
export type Project = {
  id: string;
  title: string;
  tasks: Task[];
};
export type PromptContent = { body: string; variables: { name: string; value: string; autoNumber?: number; colorIndex?: number }[] };
type InlinePart = { kind: 'text'; value: string } | { kind: 'variable'; token: string; name: string; value: string };
const inlineVariablePattern = /\{\{([^{}|]+)\|([^{}]*)\}\}/g;
function legacyInlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(inlineVariablePattern)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push({ kind: 'text', value: text.slice(cursor, index) });
    parts.push({ kind: 'variable', token: match[0], name: match[1].trim(), value: match[2] });
    cursor = index + match[0].length;
  }
  if (cursor < text.length) parts.push({ kind: 'text', value: text.slice(cursor) });
  return parts;
}
const referencePattern = /\{\{([^{}|\r\n]+)\}\}/g;
export const variableReference = (name: string) => '{{' + name + '}}';
export const variableReferences = (body: string) => body.matchAll(referencePattern);

export function parsePastedPrompt(text: string): PromptContent {
  const variables = new Map<string, PromptContent['variables'][number]>();
  const body = text.replace(/\r\n?/g, '\n').split('\n').map(line => {
    let depth = 0;
    let start = 0;
    let cursor = 0;
    let result = '';
    let nested = false;
    for (let index = 0; index < line.length; index++) {
      const character = line[index];
      if (character === '\\') {
        index++;
      } else if (character === '{' && depth === 0) {
        const braceStart = index;
        let braceDepth = 1;
        let maxDepth = 1;
        while (++index < line.length && braceDepth) {
          if (line[index] === '\\') index++;
          else if (line[index] === '{') maxDepth = Math.max(maxDepth, ++braceDepth);
          else if (line[index] === '}') braceDepth--;
        }
        const token = line.slice(braceStart, index);
        const match = maxDepth <= 2 ? /^(?:\{([^{}]+)\}|\{\{([^{}]+)\}\})$/.exec(token) : null;
        const name = (match?.[1] ?? match?.[2] ?? '').trim();
        if (braceDepth || !name || name.length > 100 || !/\p{L}/u.test(name) || /[|<>`]/.test(name)) {
          index--;
          continue;
        }
        if (!variables.has(name)) variables.set(name, { name, value: '' });
        result += line.slice(cursor, braceStart) + variableReference(name);
        cursor = index;
        index--;
      } else if (character === '[') {
        if (depth === 0) {
          start = index;
          nested = false;
        } else nested = true;
        depth++;
      } else if (character === ']' && depth > 0 && --depth === 0 && !nested) {
        const name = line.slice(start + 1, index).trim();
        const next = line[index + 1];
        const linkDefinition = next === ':' && !line.slice(0, start).trim() &&
          /^\s*(?:[a-z][a-z0-9+.-]*:\/\/|[</#])/i.test(line.slice(index + 2));
        if (line[start - 1] === '!' || next === '(' || linkDefinition ||
            name.length > 100 || !/\p{L}/u.test(name) || /[{}|<>`]/.test(name)) continue;
        if (!variables.has(name)) variables.set(name, { name, value: '' });
        result += line.slice(cursor, start) + variableReference(name);
        cursor = index + 1;
      }
    }
    return result + line.slice(cursor);
  }).join('\n');
  return { body, variables: [...variables.values()] };
}

export function replaceVariable(body: string, name: string, replacement: string) {
  return body.replace(referencePattern, (token, key) => key === name ? replacement : token);
}

export function filledPromptParts(content: PromptContent) {
  const variables = new Map(content.variables.map(({ name, value }) => [name, value]));
  const parts: { text: string; name?: string }[] = [];
  let cursor = 0;
  for (const match of variableReferences(content.body)) {
    const name = match[1];
    const value = variables.get(name);
    if (value === undefined) continue;
    if (cursor < match.index) parts.push({ text: content.body.slice(cursor, match.index) });
    if (value) parts.push({ text: value, name });
    cursor = match.index + match[0].length;
  }
  if (cursor < content.body.length) parts.push({ text: content.body.slice(cursor) });
  const first = parts.findIndex(part => part.text.trim());
  if (first < 0) return [];
  let last = parts.length - 1;
  while (!parts[last].text.trim()) last--;
  const trimmed = parts.slice(first, last + 1);
  trimmed[0].text = trimmed[0].text.trimStart();
  trimmed[trimmed.length - 1].text = trimmed[trimmed.length - 1].text.trimEnd();
  return trimmed;
}

export function assemble(content: PromptContent): string {
  return filledPromptParts(content).map(part => part.text).join('');
}

export function contentFromBlocks(blocks: Block[], variableLabel = 'Variable'): PromptContent {
  const variables: PromptContent['variables'] = [];
  const literalNames = new Set(blocks.flatMap(block => [...variableReferences(block.text)].map(match => match[1])));
  const precedingTokens = new Map<string, string>();
  function add(name: string, value: string) {
    const base = name.replace(/[{}|\r\n]/g, ' ').trim() || variableLabel;
    let unique = base;
    for (let index = 2; literalNames.has(unique) || variables.some(item => item.name === unique); index++) {
      unique = base + ' ' + index;
    }
    variables.push({ name: unique, value });
    return variableReference(unique);
  }
  const body = blocks.map((block, index) => {
    if (block.kind === 'variable') {
      const name = typeof block.name === 'string' && block.name ? block.name : variableLabel + ' ' + (index + 1);
      return add(name, block.text.trim());
    }
    const parts = legacyInlineParts(block.text.trim());
    return parts.map(part => {
      if (part.kind === 'text') return part.value;
      const previous = precedingTokens.get(part.token);
      if (previous) return previous;
      const reference = add(part.name, part.value);
      precedingTokens.set(part.token, reference);
      return reference;
    }).join('');
  }).filter(Boolean).join('\n\n');
  return { body, variables };
}

export function isPromptContent(content: unknown): content is PromptContent {
  if (!content || typeof content !== 'object' || !('body' in content) || !('variables' in content)) return false;
  return typeof content.body === 'string' && Array.isArray(content.variables)
    && content.variables.every(variable => typeof variable?.name === 'string' && typeof variable.value === 'string');
}
export const key = 'promptfold.workspace.v1';
export const uid = () => crypto.randomUUID();
export function task(title: string, description = ''): Task {
  return {
    id: uid(),
    title,
    description,
    content: { body: '', variables: [] },
    favorite: false
  };
}
const examplePrompts: Record<string, readonly string[]> = {
  content: ['Creative brief', 'Blog outline', 'Social captions'],
  product: ['Design critique'],
  research: ['Interview synthesis']
};

type SavedTask = Omit<Task, 'content'> & { content?: unknown; blocks?: Block[] };
type SavedProject = Omit<Project, 'tasks'> & { tasks: SavedTask[] };

function validSavedTask(task: SavedTask) {
  if (typeof task?.id !== 'string' || typeof task.title !== 'string' || typeof task.description !== 'string') return false;
  return isPromptContent(task.content) || (Array.isArray(task.blocks) && task.blocks.every(block =>
    typeof block?.id === 'string' && typeof block.text === 'string' && (block.kind === 'static' || block.kind === 'variable')
  ));
}

export function load(): Project[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(data) && data.every(project =>
      typeof project?.id === 'string' && typeof project.title === 'string' && Array.isArray(project.tasks) && project.tasks.every(validSavedTask)
    )) {
      const projects = (data as SavedProject[]).map(project => ({
        ...project,
        tasks: project.tasks.map(({ blocks, content, ...task }) => ({
          ...task,
          content: isPromptContent(content) ? content : contentFromBlocks(blocks ?? [])
        }))
      }));
      const retained = projects.filter(project => !Object.hasOwn(examplePrompts, project.id));
      const recovered = projects.flatMap(project => {
        if (!Object.hasOwn(examplePrompts, project.id)) return [];
        return project.tasks.filter(prompt => !examplePrompts[project.id].includes(prompt.title));
      });
      if (recovered.length) retained.push({ id: uid(), title: 'Recovered prompts', tasks: recovered });
      return retained;
    }
  } catch {/* A fresh workspace also works when storage is unavailable. */ }
  return [];
}
