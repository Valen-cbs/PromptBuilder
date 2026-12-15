import { beforeEach, describe, expect, it, vi } from 'vitest';
import community from '../../server/community-endpoint.mjs';
import { ApiError } from '../../server/http.mjs';

const mongo = vi.hoisted(() => ({ communityDatabase: vi.fn() }));
vi.mock('../../server/mongo.mjs', () => mongo);

async function request(resource, method = 'GET') {
  const response = { statusCode: 200, setHeader: vi.fn(), end: vi.fn() };
  await community({ url: '/api/community?resource=' + resource, method, headers: {} }, response);
  return { status: response.statusCode, body: JSON.parse(response.end.mock.calls[0][0]) };
}

describe('Community HTTP endpoint', () => {
  const command = vi.fn();

  beforeEach(() => {
    command.mockReset().mockResolvedValue({ ok: 1 });
    mongo.communityDatabase.mockReset().mockResolvedValue({ db: { command } });
  });

  it('pings the database for the status check', async () => {
    await expect(request('status')).resolves.toEqual({ status: 200, body: { connected: true } });
    expect(command).toHaveBeenCalledExactlyOnceWith({ ping: 1 });
  });

  it('distinguishes missing settings from a failed database ping', async () => {
    mongo.communityDatabase.mockRejectedValueOnce(new ApiError(503, 'cluster_not_configured'));
    await expect(request('status')).resolves.toEqual({
      status: 503, body: { error: 'cluster_not_configured' }
    });
    command.mockRejectedValueOnce(new Error('simulated ping failure'));
    await expect(request('status')).resolves.toEqual({
      status: 503, body: { error: 'service_unavailable' }
    });
  });

  it.each([['messages', 'GET'], ['relationships', 'GET'], ['publication', 'POST']])(
    'requires a session for %s (%s) before using the database',
    async (resource, method) => {
      await expect(request(resource, method)).resolves.toEqual({
        status: 401, body: { error: 'sign_in_required' }
      });
      expect(mongo.communityDatabase).not.toHaveBeenCalled();
    }
  );
});
