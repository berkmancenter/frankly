import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Auth } from 'firebase/auth';
import type { FirebaseApp } from 'firebase/app';
import type { Functions } from 'firebase/functions';

const mocks = vi.hoisted(() => ({
  connectFunctionsEmulator: vi.fn(),
  getFunctions: vi.fn(),
  httpsCallable: vi.fn(),
}));

vi.mock('firebase/functions', () => mocks);
vi.mock('@/utils/dev', () => ({ isDev: true }));

import { CloudFunctions } from '@/api/firebase/cloudFunctions';

describe('CloudFunctions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses the same-origin rewrite for deployed callable functions', async () => {
    vi.stubGlobal('window', {
      location: {
        hostname: 'app.frankly.org',
        origin: 'https://app.frankly.org',
      },
    });
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ result: { ok: true } }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetch);
    const auth = {
      currentUser: { getIdToken: vi.fn().mockResolvedValue('firebase-id-token') },
    } as unknown as Auth;
    const client = new CloudFunctions(
      { sameOrigin: true },
      {} as FirebaseApp,
      auth,
    );

    await expect(
      client.call('createEvent', { eventPath: 'community/c/templates/t/events/e' }),
    ).resolves.toEqual({ ok: true });

    expect(fetch).toHaveBeenCalledWith(
      'https://app.frankly.org/api/createEvent',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer firebase-id-token',
        },
        body: JSON.stringify({
          data: { eventPath: 'community/c/templates/t/events/e' },
        }),
      }),
    );
    expect(mocks.httpsCallable).not.toHaveBeenCalled();
  });

  it('connects to the Functions emulator and calls through the Firebase SDK', async () => {
    const functions = {} as Functions;
    const callable = vi.fn().mockResolvedValue({ data: { ok: true } });
    mocks.getFunctions.mockReturnValue(functions);
    mocks.httpsCallable.mockReturnValue(callable);
    const client = new CloudFunctions(
      {
        sameOrigin: true,
        emulator: { host: '127.0.0.1', port: 5001 },
      },
      {} as FirebaseApp,
    );

    await expect(client.call('createEvent', { eventPath: 'event/path' })).resolves.toEqual({
      ok: true,
    });

    expect(mocks.connectFunctionsEmulator).toHaveBeenCalledWith(
      functions,
      '127.0.0.1',
      5001,
    );
    expect(mocks.httpsCallable).toHaveBeenCalledWith(
      functions,
      'createEvent',
      undefined,
    );
    expect(callable).toHaveBeenCalledWith({ eventPath: 'event/path' });
  });

  it('uses the same-origin rewrite for the admin callables', async () => {
    vi.stubGlobal('window', {
      location: { hostname: 'app.frankly.org', origin: 'https://app.frankly.org' },
    });
    const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ result: '' }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const auth = { currentUser: { getIdToken: vi.fn().mockResolvedValue('t') } } as unknown as Auth;
    const client = new CloudFunctions({ sameOrigin: true }, {} as FirebaseApp, auth);

    await client.call('UpdateCommunity', {});
    await client.call('resolveJoinRequest', {});

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://app.frankly.org/api/UpdateCommunity',
      'https://app.frankly.org/api/resolveJoinRequest',
    ]);
  });

  it.each(['upsertExternalIntegration', 'rotateExternalIntegrationSecret'])(
    'does not log the signing secret returned by %s',
    async (name) => {
      mocks.getFunctions.mockReturnValue({} as Functions);
      mocks.httpsCallable.mockReturnValue(vi.fn().mockResolvedValue({
        data: { integrationId: 'i1', secret: 'one-time-secret' },
      }));
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      try {
        const client = new CloudFunctions({}, {} as FirebaseApp);
        await expect(client.call(name, {})).resolves.toMatchObject({ secret: 'one-time-secret' });
        expect(log).not.toHaveBeenCalled();
      } finally {
        log.mockRestore();
      }
    },
  );

  describe('post', () => {
    const signedIn = (token: string | null = 'firebase-id-token') =>
      ({ currentUser: token ? { getIdToken: vi.fn().mockResolvedValue(token) } : null }) as unknown as Auth;

    it('sends the body and the signed-in user\'s token to the HTTP function and returns its JSON', async () => {
      const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ recordings: [] }), { status: 200 }));
      vi.stubGlobal('fetch', fetch);
      const client = new CloudFunctions({ httpBaseUrl: 'https://functions.test/app' }, {} as FirebaseApp, signedIn());

      await expect(client.post('downloadRecording', { eventPath: 'p' })).resolves.toEqual({ recordings: [] });

      expect(fetch).toHaveBeenCalledWith('https://functions.test/app/downloadRecording', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer firebase-id-token' },
        body: JSON.stringify({ eventPath: 'p' }),
      });
    });

    it('rejects when nobody is signed in, without calling', async () => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      const client = new CloudFunctions({ httpBaseUrl: 'https://functions.test' }, {} as FirebaseApp, signedIn(null));

      await expect(client.post('downloadRecording', {})).rejects.toThrow('Not authenticated');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('rejects on any status but 200', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })));
      const client = new CloudFunctions({ httpBaseUrl: 'https://functions.test' }, {} as FirebaseApp, signedIn());

      await expect(client.post('repairSessionArtifacts', {})).rejects.toThrow('failed with status 500');
    });
  });
});
