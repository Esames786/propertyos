import type { Persona } from '@repo/contracts';

/** Sign-in identities this build adds to the demo's own (ALL_PERSONAS): none. See vite.config.ts. */
export const BUILD_PERSONAS: readonly Persona[] = [];
// ---- Gate E.9 (candidate): E.9's test-only procurement principals exist only in Playwright's build (build-personas.e2e.ts); none here ----
export const BUILD_PERSONAS_E9: readonly Persona[] = [];
// ---- end Gate E.9 ----
