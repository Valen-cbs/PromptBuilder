import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mongo = vi.hoisted(() => ({ MongoClient: vi.fn() }));
vi.mock('mongodb', () => mongo);

describe('communityDatabase', () => {
  const uri = 'mongodb://unit-test.invalid:27017';
  let client;
  let db;
  let index;
  let communityDatabase;

  beforeEach(async () => {
    vi.resetModules();
    vi.stubEnv('MONGODB_URI', uri);
    vi.stubEnv('MONGODB_DB', undefined);
    index = vi.fn().mockResolvedValue('test_index');
    db = { collection: vi.fn(() => ({ createIndex: index })) };
    client = {
      connect: vi.fn().mockResolvedValue(undefined),
      db: vi.fn(() => db),
      close: vi.fn().mockResolvedValue(undefined)
    };
    mongo.MongoClient.mockReset().mockImplementation(function () { return client; });
    ({ communityDatabase } = await import('../../server/mongo.mjs'));
  });

  afterEach(() => vi.unstubAllEnvs());

  it('rejects missing configuration before constructing a client', () => {
    vi.stubEnv('MONGODB_URI', undefined);
    expect(communityDatabase).toThrow(expect.objectContaining({
      status: 503, message: 'cluster_not_configured'
    }));
    expect(mongo.MongoClient).not.toHaveBeenCalled();
  });

  it('uses the default database and shares the connection across concurrent callers', async () => {
    const first = communityDatabase();
    expect(communityDatabase()).toBe(first);
    await expect(first).resolves.toEqual({ db, client });
    expect(communityDatabase()).toBe(first);
    expect(mongo.MongoClient).toHaveBeenCalledExactlyOnceWith(uri, expect.objectContaining({
      serverSelectionTimeoutMS: expect.any(Number)
    }));
    expect(client.connect).toHaveBeenCalledTimes(1);
    expect(client.db).toHaveBeenCalledExactlyOnceWith('promptfold');
    expect(db.collection).toHaveBeenCalledWith('profiles');
    expect(index).toHaveBeenCalledWith({ handle: 1 }, { unique: true });
  });

  it('waits for index creation before resolving on the configured database', async () => {
    vi.stubEnv('MONGODB_DB', 'promptfold_test');
    let finishIndex;
    index.mockImplementationOnce(() => new Promise(resolve => { finishIndex = resolve; }));
    const ready = vi.fn();
    const connection = communityDatabase().then(ready);
    await Promise.resolve();
    expect(client.db).toHaveBeenCalledExactlyOnceWith('promptfold_test');
    expect(ready).not.toHaveBeenCalled();
    finishIndex('test_index');
    await connection;
    expect(ready).toHaveBeenCalledExactlyOnceWith({ db, client });
  });

  it.each(['connection', 'indexing'])('closes the failed client and retries after %s fails', async phase => {
    const error = new Error('simulated database failure');
    const fail = phase === 'connection' ? client.connect : index;
    fail.mockRejectedValueOnce(error);
    await expect(communityDatabase()).rejects.toBe(error);
    expect(client.close).toHaveBeenCalledTimes(1);

    const newClient = { ...client, connect: vi.fn().mockResolvedValue(undefined), close: vi.fn() };
    mongo.MongoClient.mockImplementationOnce(function () { return newClient; });
    await expect(communityDatabase()).resolves.toEqual({ db, client: newClient });
    expect(mongo.MongoClient).toHaveBeenCalledTimes(2);
    expect(newClient.close).not.toHaveBeenCalled();
  });
});
