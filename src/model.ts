export type Block = {
  id: string;
  kind: 'static' | 'variable';
  title: string;
  text: string;
};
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
export function block(kind: Block['kind'], title: string, text = ''): Block {
  return {
    id: uid(),
    kind,
    title,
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
    tasks: [task('Creative brief', 'Turn project notes into a focused creative brief.', [block('static', 'Role & objective', 'Act as a senior creative strategist. Turn the project context below into a clear, actionable creative brief.'), block('variable', 'Project context', 'We’re launching a modular desk lamp for people who work from home. The campaign should feel warm, practical, and design-led.'), block('static', 'Output format', 'Organize the brief into five sections: objective, audience, key message, tone of voice, and deliverables.')]), task('Blog outline', 'Build an outline around a topic.', [block('static', 'Instructions', 'Write an outline with a clear argument and examples.'), block('variable', 'Topic')]), task('Social captions', 'Draft captions for a campaign.', [block('static', 'Instructions', 'Write three concise captions for the following campaign.'), block('variable', 'Campaign notes')])]
  }, {
    id: 'product',
    title: 'Product design',
    tasks: [task('Design critique', 'Review a design decision.', [block('static', 'Instructions', 'Review this design for clarity and accessibility.'), block('variable', 'Design notes')])]
  }, {
    id: 'research',
    title: 'Research lab',
    tasks: [task('Interview synthesis', 'Find themes across interviews.', [block('static', 'Instructions', 'Summarize recurring themes and include supporting quotes.'), block('variable', 'Interview transcript')])]
  }];
}
export function load(): Project[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(data) && data.length && data.every(p => typeof p?.id === 'string' && typeof p.title === 'string' && Array.isArray(p.tasks) && p.tasks.every((t: Task) => typeof t?.id === 'string' && typeof t.title === 'string' && typeof t.description === 'string' && Array.isArray(t.blocks) && t.blocks.every(b => b && ['static', 'variable'].includes(b.kind) && typeof b.text === 'string' && typeof b.title === 'string')))) return data;
  } catch {/* A fresh workspace also works when storage is unavailable. */ }
  return seed();
}
export const assemble = (blocks: Block[]) => blocks.map(b => b.text.trim()).filter(Boolean).join('\n\n');
