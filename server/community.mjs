import { ObjectId } from 'mongodb';
import { ApiError } from './http.mjs';

const active = { state: 'published' };
const pageSize = 24;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const allowedHandles = /^[a-z0-9][a-z0-9_]{2,27}$/;

function string(value, max, optional = false) {
  if (value === undefined && optional) return '';
  if (typeof value !== 'string' || value.length > max || (!optional && !value.trim())) {
    throw new ApiError(400, 'invalid_input');
  }
  return value.trim();
}

function objectId(value) {
  if (!value || !/^[0-9a-f]{24}$/i.test(value)) throw new ApiError(400, 'invalid_id');
  return new ObjectId(value);
}

function peerId(value, viewer) {
  if (typeof value !== 'string' || !uuid.test(value) || value.toLowerCase() === viewer) {
    throw new ApiError(400, 'invalid_member');
  }
  return value.toLowerCase();
}

const relationshipId = (left, right) => [left, right].sort().join(':');
const availableRelationship = { state: 'accepted', 'blockedBy.0': { $exists: false } };
const noBlocks = { 'blockedBy.0': { $exists: false } };
const publicationProjection = { recipientId: 0, clientId: 0 };

function templateFields(body, allowEmpty = false) {
  const template = string(body.body, 18_000, allowEmpty);
  const variables = [...new Set(Array.from(template.matchAll(/\{\{([^{}|\r\n]{1,100})\}\}/g), match => match[1]))];
  if (variables.length > 80) throw new ApiError(400, 'invalid_input');
  return { title: string(body.title, 100), description: string(body.description, 240, true), body: template, variables };
}

async function page(collection, filter, params, projection = undefined, direction = -1) {
  const before = params.get('cursor');
  const query = before ? { $and: [filter, { _id: { [direction === -1 ? '$lt' : '$gt']: objectId(before) } }] } : filter;
  const items = await collection.find(query, { projection }).sort({ _id: direction }).limit(pageSize + 1).toArray();
  const hasMore = items.length > pageSize;
  if (hasMore) items.pop();
  return { items, cursor: hasMore ? items.at(-1)._id.toHexString() : null };
}

async function visiblePublication(db, value, viewer) {
  const publication = await db.collection('publications').findOne({ _id: objectId(value), ...active });
  if (publication?.visibility === 'public' || publication && publication.authorId === viewer) return publication;
  if (publication && viewer && (publication.visibility === 'friends' ||
    publication.visibility === 'private' && publication.recipientId === viewer) && await db.collection('relationships').findOne({
    _id: relationshipId(publication.authorId, viewer), ...availableRelationship
  }, { projection: { _id: 1 } })) return publication;
  throw new ApiError(404, 'publication_not_found');
}

async function withFriendship(db, client, viewer, peer, action) {
  return client.withSession(session => session.withTransaction(async () => {
    const relationship = await db.collection('relationships').findOneAndUpdate({
      _id: relationshipId(viewer, peer), ...availableRelationship
    }, { $inc: { operationVersion: 1 } }, { session, projection: { _id: 1 } });
    if (!relationship) throw new ApiError(404, 'conversation_not_found');
    return action(relationship._id, session);
  }));
}

export const readers = {
  async profile({ db, viewer, params }) {
    const handle = params.get('handle')?.trim().replace(/^@/, '').toLowerCase();
    const criteria = handle ? { handle } : { _id: viewer };
    if (!handle && !viewer) throw new ApiError(401, 'sign_in_required');
    const profile = await db.collection('profiles').findOne(criteria);
    if (!profile && handle) throw new ApiError(404, 'profile_not_found');
    return { profile };
  },
  async feed({ db, viewer, params }) {
    const scope = params.get('scope') ?? 'public';
    const filter = { ...active };
    if (scope === 'public') filter.visibility = 'public';
    else {
      if (!viewer) throw new ApiError(401, 'sign_in_required');
      if (scope === 'mine') filter.authorId = viewer;
      else if (scope === 'friends') {
        const links = await db.collection('relationships').find({ members: viewer, ...availableRelationship },
          { projection: { members: 1 } }).toArray();
        filter.authorId = { $in: links.map(link => link.members.find(member => member !== viewer)) };
        filter.$or = [{ visibility: 'friends' }, { visibility: 'private', recipientId: viewer }];
      } else throw new ApiError(400, 'invalid_scope');
    }
    const tag = params.get('tag');
    if (tag) filter.tags = string(tag, 35).toLowerCase();
    return page(db.collection('publications'), filter, params, { ...publicationProjection, body: 0, variables: 0, prompts: 0 });
  },
  async publication({ db, viewer, params }) {
    const { recipientId, clientId, ...publication } = await visiblePublication(db, params.get('id'), viewer);
    return { publication };
  },
  async comments({ db, viewer, params }) {
    const publication = await visiblePublication(db, params.get('id'), viewer);
    return page(db.collection('comments'), { publicationId: publication._id, state: 'visible' }, params);
  },
  async relationships({ db, viewer }) {
    const items = await db.collection('relationships').find({
      members: viewer, $or: [{ state: { $in: ['pending', 'accepted'] }, ...noBlocks }, { blockedBy: viewer }]
    }, { projection: { _id: 0, members: 1, requesterId: 1, state: 1, blockedBy: 1 } }).limit(500).toArray();
    const peers = items.map(link => link.members.find(member => member !== viewer));
    const profiles = await db.collection('profiles').find({ _id: { $in: peers } }).toArray();
    const profilesById = new Map(profiles.map(profile => [profile._id, profile]));
    return { items: items.map((link, index) => ({
      peer: peers[index], profile: profilesById.get(peers[index]) ?? null,
      state: link.blockedBy?.includes(viewer) ? 'blocked' : link.state,
      incoming: link.requesterId !== viewer
    })) };
  },
  async messages({ db, viewer, params }) {
    const peer = peerId(params.get('peer'), viewer);
    const id = relationshipId(viewer, peer);
    if (!await db.collection('relationships').findOne({ _id: id, ...availableRelationship })) {
      throw new ApiError(404, 'conversation_not_found');
    }
    const after = params.get('after');
    if (after) return page(db.collection('messages'), { relationshipId: id, _id: { $gt: objectId(after) } }, new URLSearchParams(), undefined, 1);
    return page(db.collection('messages'), { relationshipId: id }, params);
  },
  async reports({ db, params, moderator }) {
    if (!moderator) throw new ApiError(403, 'moderator_required');
    return page(db.collection('reports'), { state: 'open' }, params);
  }
};

export const writers = {
  async profile({ db, viewer, body }) {
    const handle = string(body.handle, 28).toLowerCase();
    const name = string(body.name, 70);
    if (!allowedHandles.test(handle)) throw new ApiError(400, 'invalid_handle');
    try {
      const profile = await db.collection('profiles').findOneAndUpdate({ _id: viewer }, { $set: { handle, name } },
        { upsert: true, returnDocument: 'after' });
      return { profile };
    } catch (error) {
      if (error.code === 11000) throw new ApiError(409, 'handle_taken');
      throw error;
    }
  },
  async publication({ db, client, viewer, body }) {
    if (!['public', 'friends', 'private'].includes(body.visibility)) throw new ApiError(400, 'invalid_visibility');
    const profile = await db.collection('profiles').findOne({ _id: viewer });
    if (!profile) throw new ApiError(409, 'profile_required');
    if (body.kind !== undefined && !['prompt', 'project'].includes(body.kind)) throw new ApiError(400, 'invalid_input');
    const kind = body.kind ?? 'prompt';
    const recipientId = body.visibility === 'private' ? peerId(body.recipientId, viewer) : undefined;
    let content;
    if (kind === 'project') {
      if (!Array.isArray(body.prompts) || body.prompts.length < 1 || body.prompts.length > 100 ||
        body.prompts.some(prompt => !prompt || typeof prompt !== 'object' || Array.isArray(prompt))) {
        throw new ApiError(400, 'invalid_input');
      }
      content = { title: string(body.title, 100), description: string(body.description, 240, true), prompts: body.prompts.map(prompt => templateFields(prompt, true)) };
    } else content = templateFields(body);
    const tags = body.tags ?? [];
    if (!Array.isArray(tags) || tags.length > 8) throw new ApiError(400, 'invalid_input');
    const document = {
      authorId: viewer, authorName: profile.name, authorHandle: profile.handle,
      ...content, kind, ...(recipientId ? { recipientId } : {}),
      tags: [...new Set(tags.map(tag => string(tag, 35).toLowerCase()))],
      visibility: body.visibility, state: 'published', createdAt: new Date()
    };
    if (typeof body.clientId !== 'string' || !uuid.test(body.clientId)) throw new ApiError(400, 'invalid_id');
    const clientId = body.clientId.toLowerCase();
    const publications = db.collection('publications');
    const criteria = { clientId, authorId: viewer };
    function save(session) {
      return publications.findOneAndUpdate(criteria,
        { $setOnInsert: document }, { session, upsert: true, returnDocument: 'after', projection: publicationProjection });
    }
    let publication;
    try {
      publication = recipientId ? await withFriendship(db, client, viewer, recipientId, (_, session) => save(session)) : await save();
    } catch (error) {
      if (error.code !== 11000) throw error;
      publication = await publications.findOne(criteria, { projection: publicationProjection });
      if (!publication) throw error;
    }
    return { publication };
  },
  async withdraw({ db, viewer, body }) {
    const result = await db.collection('publications').updateOne({ _id: objectId(body.id), authorId: viewer, ...active },
      { $set: { state: 'withdrawn' } });
    if (!result.matchedCount) throw new ApiError(404, 'publication_not_found');
    return { ok: true };
  },
  async comment({ db, viewer, body }) {
    const publication = await visiblePublication(db, body.id, viewer);
    const profile = await db.collection('profiles').findOne({ _id: viewer });
    if (!profile) throw new ApiError(409, 'profile_required');
    const document = { publicationId: publication._id, authorId: viewer, authorName: profile.name,
      text: string(body.text, 1500), state: 'visible', createdAt: new Date() };
    const { insertedId } = await db.collection('comments').insertOne(document);
    return { comment: { ...document, _id: insertedId } };
  },
  async relationships({ db, viewer, body }) {
    const peer = peerId(body.peer, viewer);
    const links = db.collection('relationships');
    const _id = relationshipId(viewer, peer);
    if (body.operation === 'request') {
      const profiles = await db.collection('profiles').countDocuments({ _id: { $in: [viewer, peer] } });
      if (profiles !== 2) throw new ApiError(404, 'profile_not_found');
      await links.updateOne({ _id }, { $setOnInsert: { members: [viewer, peer], state: 'none', blockedBy: [] } }, { upsert: true });
      const result = await links.updateOne({ _id, state: 'none', ...noBlocks }, { $set: { state: 'pending', requesterId: viewer } });
      if (!result.matchedCount) throw new ApiError(409, 'relationship_unavailable');
    } else if (body.operation === 'accept') {
      const result = await links.updateOne({ _id, state: 'pending', requesterId: peer, ...noBlocks }, { $set: { state: 'accepted' } });
      if (!result.matchedCount) throw new ApiError(404, 'relationship_not_found');
    } else if (body.operation === 'remove') {
      await links.updateOne({ _id }, { $set: { state: 'none' }, $unset: { requesterId: '' } });
    } else if (body.operation === 'block') {
      await links.updateOne({ _id }, {
        $setOnInsert: { members: [viewer, peer] }, $set: { state: 'none' }, $unset: { requesterId: '' },
        $addToSet: { blockedBy: viewer }
      }, { upsert: true });
    } else if (body.operation === 'unblock') {
      await links.updateOne({ _id }, { $pull: { blockedBy: viewer } });
    } else throw new ApiError(400, 'invalid_operation');
    return { ok: true };
  },
  async message({ db, client, viewer, body }) {
    const peer = peerId(body.peer, viewer);
    const clientId = body.clientId;
    if (typeof clientId !== 'string' || !uuid.test(clientId)) throw new ApiError(400, 'invalid_id');
    const text = string(body.text, 2000);
    return withFriendship(db, client, viewer, peer, async (id, session) => {
      const fields = { relationshipId: id, authorId: viewer, clientId: clientId.toLowerCase() };
      const message = await db.collection('messages').findOneAndUpdate(fields,
        { $setOnInsert: { ...fields, text, createdAt: new Date() } }, { session, upsert: true, returnDocument: 'after' });
      return { message };
    });
  },
  async report({ db, viewer, body }) {
    const publication = await visiblePublication(db, body.id, viewer);
    const commentId = body.commentId ? objectId(body.commentId) : null;
    if (commentId && !await db.collection('comments').findOne({ _id: commentId, publicationId: publication._id, state: 'visible' })) {
      throw new ApiError(404, 'comment_not_found');
    }
    const filter = { publicationId: publication._id, commentId, reporterId: viewer };
    const reason = string(body.reason, 400);
    await db.collection('reports').updateOne(filter,
      { $setOnInsert: { ...filter, reason, state: 'open', createdAt: new Date() } }, { upsert: true });
    return { ok: true };
  },
  async moderate({ db, client, viewer, moderator, body }) {
    if (!moderator) throw new ApiError(403, 'moderator_required');
    const id = objectId(body.id);
    const reason = string(body.reason, 400);
    await client.withSession(session => session.withTransaction(async () => {
      const report = await db.collection('reports').findOneAndUpdate({ _id: id, state: 'open' },
        { $set: { state: 'resolved', resolvedBy: viewer, resolution: reason, resolvedAt: new Date() } }, { session });
      if (!report) throw new ApiError(404, 'report_not_found');
      if (body.hide === true) {
        if (report.commentId) {
          await db.collection('comments').updateOne({ _id: report.commentId, state: 'visible' },
            { $set: { state: 'hidden' } }, { session });
        } else {
          await db.collection('publications').updateOne({ _id: report.publicationId, ...active },
            { $set: { state: 'hidden' } }, { session });
        }
      }
    }));
    return { ok: true };
  }
};
