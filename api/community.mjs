import { account, ApiError, endpoint, jsonBody } from '../server/http.mjs';
import { communityDatabase } from '../server/mongo.mjs';
import { readers, writers } from '../server/community.mjs';

const privateReads = new Set(['relationships', 'messages', 'reports']);

export default endpoint(async (request, params) => {
  const resource = params.get('resource') ?? 'feed';
  const read = request.method === 'GET';
  if (!read && request.method !== 'POST') throw new ApiError(405, 'method_not_allowed');
  if (read && resource === 'status') {
    const { db } = await communityDatabase();
    await db.command({ ping: 1 });
    return { connected: true };
  }
  const handlers = read ? readers : writers;
  if (!Object.hasOwn(handlers, resource)) throw new ApiError(404, 'unknown_resource');
  const user = await account(request, !read || privateReads.has(resource));
  const { db, client } = await communityDatabase();
  const moderator = !!user && (process.env.COMMUNITY_MODERATOR_IDS ?? '').split(',')
    .some(id => id.trim() === user.id);
  return handlers[resource]({
    db, client, viewer: user?.id, moderator, params,
    body: read ? null : await jsonBody(request, resource === 'publication' ? 256_000 : undefined)
  });
});
