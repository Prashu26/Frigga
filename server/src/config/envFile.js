import { config as loadDotenv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

/**
 * Canonical env loading for PulseWatch.
 *
 * Precedence (highest first):
 *   1. Real process environment variables (shell / Docker / CI)
 *   2. <repo-root>/.env          (canonical: `cp .env.example .env` at the root)
 *   3. <repo-root>/server/.env   (backwards compatibility only)
 *
 * The repo root is resolved from this file's own URL (src/config/envFile.js
 * → ../../..), never from process.cwd(), so `cd server && npm run dev`
 * loads the same root .env as running from the repo root.
 *
 * Skipped entirely when NODE_ENV === 'test': Jest's globalSetup is
 * authoritative there and a developer's local .env must never leak into tests.
 */
const configDir = dirname(fileURLToPath(import.meta.url)); // server/src/config
const repoRoot = resolve(configDir, '..', '..', '..');

export function loadEnvFiles() {
  if (process.env.NODE_ENV === 'test') return;
  // override: false — real env wins, and the root .env (loaded first) wins
  // over server/.env for any variable set in both.
  loadDotenv({ path: resolve(repoRoot, '.env'), override: false, quiet: true });
  loadDotenv({ path: resolve(repoRoot, 'server', '.env'), override: false, quiet: true });
}

// Load on import so entrypoints (index.js, seed.js) get env before anything
// else reads process.env. Importing this module has no other side effects.
loadEnvFiles();
