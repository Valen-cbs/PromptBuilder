import type { User } from '@supabase/supabase-js';
import { contentFromBlocks, isPromptContent, type Block, type Project, type PromptContent, type Task } from './model';
import { supabase } from './supabase';

type RemoteProject = { id: string; title: string; position: number };
type RemotePrompt = { id: string; project_id: string; title: string; description: string; favorite: boolean; position: number };
type RemoteBlock = { id: string; prompt_id: string; kind: Block['kind']; name: string | null; content: string; position: number };

export async function loadCloudWorkspace(user: User): Promise<Project[] | null> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: projectRows, error: projectError } = await supabase
    .from('projects').select('id,title,position').eq('owner_id', user.id).order('position');
  if (projectError) throw projectError;
  if (!projectRows.length) return null;

  const { data: promptRows, error: promptError } = await supabase
    .from('prompts').select('id,project_id,title,description,favorite,position').eq('owner_id', user.id).order('position');
  if (promptError) throw promptError;
  const { data: blockRows, error: blockError } = await supabase
    .from('prompt_blocks').select('id,prompt_id,kind,name,content,position').eq('owner_id', user.id).order('position');
  if (blockError) throw blockError;

  const blocksByPrompt = new Map<string, Block[]>();
  const contentByPrompt = new Map<string, PromptContent>();
  for (const row of blockRows as RemoteBlock[]) {
    if (row.id === row.prompt_id) {
      try {
        const content: unknown = JSON.parse(row.content);
        if (isPromptContent(content)) {
          contentByPrompt.set(row.prompt_id, content);
          continue;
        }
      } catch { /* Legacy rows remain readable. */ }
    }
    const list = blocksByPrompt.get(row.prompt_id) ?? [];
    list.push(row.kind === 'variable'
      ? { id: row.id, kind: row.kind, text: row.content, ...(row.name ? { name: row.name } : {}) }
      : { id: row.id, kind: row.kind, text: row.content });
    blocksByPrompt.set(row.prompt_id, list);
  }

  const tasksByProject = new Map<string, Task[]>();
  for (const row of promptRows as RemotePrompt[]) {
    const list = tasksByProject.get(row.project_id) ?? [];
    list.push({
      id: row.id,
      title: row.title,
      description: row.description,
      favorite: row.favorite,
      content: contentByPrompt.get(row.id) ?? contentFromBlocks(blocksByPrompt.get(row.id) ?? [])
    });
    tasksByProject.set(row.project_id, list);
  }
  return (projectRows as RemoteProject[]).map(row => ({
    id: row.id,
    title: row.title,
    tasks: tasksByProject.get(row.id) ?? []
  }));
}

function workspaceRows(projects: Project[], ownerId: string) {
  const projectRows = projects.map((project, position) => ({
    id: project.id, owner_id: ownerId, title: project.title, position
  }));
  const promptRows = projects.flatMap(project => project.tasks.map((task, position) => ({
    id: task.id, owner_id: ownerId, project_id: project.id,
    title: task.title, description: task.description, favorite: task.favorite, position
  })));
  // Using the prompt ID makes the single document row safe to retry after an interrupted save.
  const blockRows = projects.flatMap(project => project.tasks.map(task => ({
    id: task.id, owner_id: ownerId, prompt_id: task.id, kind: 'static',
    name: null, content: JSON.stringify(task.content), position: 0
  })));
  return { projects: projectRows, prompts: promptRows, prompt_blocks: blockRows };
}

export async function saveCloudWorkspace(user: User, projects: Project[], language: string, previous: Project[], previousLanguage: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const before = workspaceRows(previous, user.id);
  const after = workspaceRows(projects, user.id);
  const updated_at = new Date().toISOString();
  for (const table of ['projects', 'prompts', 'prompt_blocks'] as const) {
    const prior = new Map(before[table].map(row => [row.id, JSON.stringify(row)]));
    const changes = after[table].filter(row => prior.get(row.id) !== JSON.stringify(row));
    if (changes.length) {
      const { error } = await supabase.from(table).upsert(changes.map(row => ({ ...row, updated_at })));
      if (error) throw error;
    }
  }
  const blockIds = new Set(after.prompt_blocks.map(row => row.id));
  const removed = before.prompt_blocks.filter(row => !blockIds.has(row.id)).map(row => row.id);
  if (removed.length) {
    const { error } = await supabase.from('prompt_blocks').delete().eq('owner_id', user.id).in('id', removed);
    if (error) throw error;
  }
  if (language !== previousLanguage) {
    const { error } = await supabase.from('user_preferences').upsert({
      user_id: user.id, language: language === 'zh-Hans' ? 'zh' : language, updated_at
    });
    if (error) throw error;
  }
}

export async function loadCloudLanguage(user: User): Promise<string | null> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('user_preferences').select('language').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  return data?.language === 'zh' ? 'zh-Hans' : data?.language ?? null;
}
