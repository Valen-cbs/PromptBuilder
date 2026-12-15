import { expect, test } from 'vitest';
import type { Task } from '../../src/model';
import { mergeWorkspaceBackup, readWorkspaceBackup } from '../../src/workspaceBackup';

const saved: Task = {
  id: 'saved', title: 'Saved locally', description: '',
  content: { body: 'Hello {{name}}', variables: [{ name: 'name', value: 'Sam' }] },
  favorite: true
};

test('imports the previous origin’s workspace without replacing local edits or duplicating prompts', () => {
  const backup = readWorkspaceBackup(JSON.stringify([
    { id: 'project', title: 'Former name', tasks: [{ ...saved, id: 'edited' }, saved] },
    { id: 'second', title: 'Imported project', tasks: [saved] }
  ]));
  const edited = { ...saved, id: 'edited', title: 'Current edit' };
  const current = [{ id: 'project', title: 'Current name', tasks: [edited] }];
  const merged = mergeWorkspaceBackup(current, backup);

  expect(merged).toEqual([
    { id: 'project', title: 'Current name', tasks: [edited, saved] },
    { id: 'second', title: 'Imported project', tasks: [] }
  ]);
  expect(mergeWorkspaceBackup(merged, backup)).toEqual(merged);
});

test('rejects corrupted files before changing the workspace', () => {
  expect(() => readWorkspaceBackup('{"projects":[]}')).toThrow();
  expect(() => readWorkspaceBackup('[{"id":"project","title":"Promptfold","tasks":[null]}]')).toThrow();
});
