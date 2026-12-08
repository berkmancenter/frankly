import type { Backend } from '../backend';
import { createFirebaseApi } from './api';
import { createFirebaseAuthService } from './authService';
import { getFirebaseClient, useFirebaseEmulators } from './client';

export function createFirebaseBackend(): Backend {
	const client = getFirebaseClient();
	return {
		api: createFirebaseApi(client),
		// Against the emulator Flutter keeps the session in sessionStorage; match it.
		auth: createFirebaseAuthService(client, { sessionPersistence: useFirebaseEmulators() }),
	};
}
