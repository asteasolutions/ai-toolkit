import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'cascade.mjs');

// The cascade shells out to copilot and gh, resolved via PATH. Tests must not
// depend on whether the developer's machine happens to have those installed, so
// the default PATH strips every directory that provides one. A test needing a
// stub prepends its own bin dir, which then wins.
const EXTERNAL_CLIS = ['copilot', 'gh'];
const HERMETIC_PATH = (process.env.PATH ?? '')
  .split(':')
  .filter((dir) => dir && !EXTERNAL_CLIS.some((bin) => existsSync(join(dir, bin))))
  .join(':');

/**
 * Spawns the cascade CLI — the E2E seam. Never throws on non-zero exit;
 * tests assert on the exit code explicitly.
 *
 * @param {string[]} args
 * @param {{ env?: Record<string, string> }} [opts]
 * @returns {Promise<{ stdout: string, stderr: string, code: number }>}
 */
export function runCascade(args, { env = {} } = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [SCRIPT, ...args],
      // GIT_CONFIG_COUNT: '0' drops env-injected command-line git config (IDE
      // sandboxes set safe.bareRepository, which breaks the bare-repo fixtures).
      { env: { ...process.env, PATH: HERMETIC_PATH, GIT_CONFIG_COUNT: '0', ...env } },
      (error, stdout, stderr) => {
        if (error && error.code === undefined) return reject(error);
        resolve({ stdout, stderr, code: error ? /** @type {number} */ (error.code) : 0 });
      },
    );
  });
}
