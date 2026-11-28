/**
 * Gate E.3 (Wave 2 integration): Playwright's build only. With PROPERTYOS_E2E_PRINCIPALS=1, vite.config.ts
 * resolves `./prototype/build-personas` to this module, which adds the unlisted test-only pricing principals.
 * No other build imports it, so a normal build (its files and its sourcemaps) holds no trace of them.
 */
// Gate E.9 (candidate): E.9's test-only procurement principals join E.3's (was `export { E3QA_TEST_PRINCIPALS as BUILD_PERSONAS } …`).
import type { Persona } from '@repo/contracts';
import { E3QA_TEST_PRINCIPALS, E9QA_TEST_PRINCIPALS } from '@repo/fixtures/testing';
export const BUILD_PERSONAS: readonly Persona[] = [...E3QA_TEST_PRINCIPALS, ...E9QA_TEST_PRINCIPALS];
