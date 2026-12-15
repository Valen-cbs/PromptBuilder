import { MongoClient } from 'mongodb';
import { ApiError } from './http.mjs';

let connection;

async function connect() {
  const client = new MongoClient(process.env.MONGODB_URI, {
    maxPoolSize: 8,
    serverSelectionTimeoutMS: 4500
  });
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'promptfold');
    await Promise.all([
      db.collection('profiles').createIndex({ handle: 1 }, { unique: true }),
      db.collection('publications').createIndex({ visibility: 1, state: 1, _id: -1 }),
      db.collection('publications').createIndex({ authorId: 1, state: 1, _id: -1 }),
      db.collection('publications').createIndex({ authorId: 1, clientId: 1 }, { unique: true }),
      db.collection('relationships').createIndex({ members: 1, state: 1 }),
      db.collection('comments').createIndex({ publicationId: 1, _id: -1 }),
      db.collection('messages').createIndex({ relationshipId: 1, _id: -1 }),
      db.collection('messages').createIndex({ relationshipId: 1, authorId: 1, clientId: 1 }, { unique: true }),
      db.collection('reports').createIndex({ publicationId: 1, commentId: 1, reporterId: 1 }, { unique: true }),
      db.collection('reports').createIndex({ state: 1, _id: -1 })
    ]);
    return { db, client };
  } catch (error) {
    await client.close();
    throw error;
  }
}

export function communityDatabase() {
  if (!process.env.MONGODB_URI) throw new ApiError(503, 'cluster_not_configured');
  connection ??= connect().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}
