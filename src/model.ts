export type Block = {
  id: string;
  text: string;
} & ({ kind: 'static' } | { kind: 'variable'; name?: string });
export type Task = {
  id: string;
  title: string;
  description: string;
  blocks: Block[];
  favorite: boolean;
};
export type Project = {
  id: string;
  title: string;
  tasks: Task[];
};
export const key = 'promptfold.workspace.v1';
export const uid = () => crypto.randomUUID();
export function block(kind: Block['kind'], text = ''): Block {
  return {
    id: uid(),
    kind,
    text
  };
}
export function task(title: string, description = '', blocks: Block[] = []): Task {
  return {
    id: uid(),
    title,
    description,
    blocks,
    favorite: false
  };
}
function seed(): Project[] {
  return [{
    id: 'content',
    title: 'Content studio',
    tasks: [task('Creative brief', 'Turn project notes into a focused creative brief.', [block('static', 'Act as a senior creative strategist. Turn the project context below into a clear, actionable creative brief.'), block('variable', 'We’re launching a modular desk lamp for people who work from home. The campaign should feel warm, practical, and design-led.'), block('static', 'Organize the brief into five sections: objective, audience, key message, tone of voice, and deliverables.')]), task('Blog outline', 'Build an outline around a topic.', [block('static', 'Write an outline with a clear argument and examples.'), block('variable')]), task('Social captions', 'Draft captions for a campaign.', [block('static', 'Write three concise captions for the following campaign.'), block('variable')])]
  }, {
    id: 'product',
    title: 'Product design',
    tasks: [task('Design critique', 'Review a design decision.', [block('static', 'Review this design for clarity and accessibility.'), block('variable')])]
  }, {
    id: 'research',
    title: 'Research lab',
    tasks: [task('Interview synthesis', 'Find themes across interviews.', [block('static', 'Summarize recurring themes and include supporting quotes.'), block('variable')])]
  }];
}
export function load(): Project[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(data) && data.length && data.every(p => typeof p?.id === 'string' && typeof p.title === 'string' && Array.isArray(p.tasks) && p.tasks.every((t: Task) => typeof t?.id === 'string' && typeof t.title === 'string' && typeof t.description === 'string' && Array.isArray(t.blocks) && t.blocks.every(b => b && ['static', 'variable'].includes(b.kind) && typeof b.text === 'string' && typeof b.id === 'string')))) {
      // Keep existing block data and accept workspaces saved before variables had names.
      return (data as Project[]).map(project => ({
        ...project,
        tasks: project.tasks.map(task => ({
          ...task,
          blocks: task.blocks.map(block => {
            const { id, kind, text } = block;
            if (kind === 'variable' && typeof block.name === 'string') {
              return { id, kind, text, name: block.name };
            }
            return { id, kind, text };
          })
        }))
      }));
    }
  } catch {/* A fresh workspace also works when storage is unavailable. */ }
  return seed();
}
export const assemble = (blocks: Block[]) => blocks.map(b => b.text.trim()).filter(Boolean).join('\n\n');
