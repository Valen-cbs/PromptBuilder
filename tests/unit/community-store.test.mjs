import { expect, it, vi } from 'vitest';
import { readers } from '../../server/community.mjs';

it('queries only published public entries for the public feed', async () => {
  const cursor = {
    sort: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    toArray: vi.fn().mockResolvedValue([])
  };
  const find = vi.fn(() => cursor);
  const db = { collection: vi.fn(() => ({ find })) };

  await expect(readers.feed({ db, params: new URLSearchParams({ scope: 'public' }) }))
    .resolves.toEqual({ items: [], cursor: null });
  expect(db.collection).toHaveBeenCalledExactlyOnceWith('publications');
  expect(find).toHaveBeenCalledExactlyOnceWith(
    { state: 'published', visibility: 'public' }, expect.anything()
  );
});

it('rejects anonymous friend and own feeds before querying the database', async () => {
  const db = { collection: vi.fn() };
  for (const scope of ['friends', 'mine']) {
    await expect(readers.feed({ db, params: new URLSearchParams({ scope }) }))
      .rejects.toMatchObject({ status: 401, message: 'sign_in_required' });
  }
  expect(db.collection).not.toHaveBeenCalled();
});
