import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);

/**
 * Runs git isolated from the developer's real configuration.
 * @param {string[]} args
 * @param {{ cwd: string }} opts
 */
export async function git(args, { cwd }) {
  return execFileP('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_COUNT: '0', // drop env-injected command-line config (IDE sandboxes set safe.bareRepository)
      GIT_AUTHOR_NAME: 'fixture',
      GIT_AUTHOR_EMAIL: 'fixture@test',
      GIT_COMMITTER_NAME: 'fixture',
      GIT_COMMITTER_EMAIL: 'fixture@test',
    },
  });
}

/**
 * Builds a bare origin repository seeded with a main branch (plus release tags),
 * release branches, and develop — the shape the cascade discovers against.
 *
 * Branches listed in `files` each get one commit adding those files, so
 * branches genuinely diverge and merges (or conflicts) are real.
 *
 * @param {{
 *   mainBranch?: string,
 *   releaseBranches?: string[],
 *   tags?: string[],
 *   extraBranches?: string[],
 *   develop?: boolean,
 *   files?: Record<string, Record<string, string>>,
 * }} [shape]
 * @returns {Promise<{ origin: string, seed: string, cleanup: () => Promise<void> }>}
 */
export async function makeFixture({
  mainBranch = 'master',
  releaseBranches = [],
  tags = [],
  extraBranches = [],
  develop = true,
  files = {},
} = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'cascade-fixture-'));
  const origin = join(dir, 'origin.git');
  const seed = join(dir, 'seed');

  await git(['init', '--bare', `--initial-branch=${mainBranch}`, origin], { cwd: dir });
  await git(['clone', origin, seed], { cwd: dir });
  await git(['commit', '--allow-empty', '-m', 'initial commit'], { cwd: seed });
  for (const tag of tags) {
    await git(['tag', tag], { cwd: seed });
  }
  for (const branch of [...releaseBranches, ...extraBranches, ...(develop ? ['develop'] : [])]) {
    await git(['branch', branch], { cwd: seed });
  }
  for (const [branch, fileMap] of Object.entries(files)) {
    await git(['checkout', branch], { cwd: seed });
    for (const [name, content] of Object.entries(fileMap)) {
      await writeFile(join(seed, name), content);
    }
    await git(['add', '--all'], { cwd: seed });
    await git(['commit', '-m', `seed ${branch}`], { cwd: seed });
  }
  await git(['push', '--all', 'origin'], { cwd: seed });
  await git(['push', '--tags', 'origin'], { cwd: seed });

  return {
    origin,
    seed,
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
