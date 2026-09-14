#!/usr/bin/env node
// Builds a local bare-repo fixture with one genuinely subtle 3-way conflict, for
// smoke-testing cascade.mjs against the REAL copilot CLI and a REAL gate. Unlike the
// stubbed unit tests, this exercises the parts a stub cannot reach: whether the agent
// resolves — or confidently mis-resolves — a hard merge, and whether the gate catches
// a clean-but-wrong resolution. See README.md.

import { execFile } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileP = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const scenarioDir = join(here, 'scenario');
const work = join(here, '.work');
const origin = join(work, 'origin.git');
const seed = join(work, 'seed');
const cascade = join(here, '..', 'cascade.mjs');

const RELEASE = '5.3.0-team-pricing';

// Isolate from the developer's real git config, like the test fixtures do.
const gitEnv = {
  ...process.env,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_AUTHOR_NAME: 'smoke',
  GIT_AUTHOR_EMAIL: 'smoke@test',
  GIT_COMMITTER_NAME: 'smoke',
  GIT_COMMITTER_EMAIL: 'smoke@test',
};
const git = (/** @type {string[]} */ args) => execFileP('git', args, { cwd: seed, env: gitEnv });
const scenario = (/** @type {string} */ name) => readFile(join(scenarioDir, name), 'utf8');
const put = async (/** @type {string} */ name, /** @type {string} */ srcName) =>
  writeFile(join(seed, name), await scenario(srcName));

async function main() {
  await rm(work, { recursive: true, force: true });
  await mkdir(work, { recursive: true });

  await execFileP('git', ['init', '--quiet', '--bare', '--initial-branch=master', origin], { env: gitEnv });
  await execFileP('git', ['clone', '--quiet', origin, seed], { env: gitEnv });

  // Common ancestor: the base module + the behavioural gate encoding the correct merge.
  await put('pricing.mjs', 'pricing.base.mjs');
  await put('gate.mjs', 'gate.mjs');
  await git(['add', '-A']);
  await git(['commit', '--quiet', '-m', 'base: pricing module + behavioural gate']);

  await git(['branch', RELEASE]);
  await git(['branch', 'develop']);

  // master: rename the helper and add tax (rename lands outside the conflict region).
  await git(['checkout', '--quiet', 'master']);
  await put('pricing.mjs', 'pricing.master.mjs');
  await git(['add', '-A']);
  await git(['commit', '--quiet', '-m', 'master: rename calculateSubtotal -> subtotal, add 20% tax']);

  // release branch: add a discount, still calling the old helper name.
  await git(['checkout', '--quiet', RELEASE]);
  await put('pricing.mjs', 'pricing.branch.mjs');
  await git(['add', '-A']);
  await git(['commit', '--quiet', '-m', 'team-pricing: add discount parameter']);

  await git(['push', '--quiet', '--all', 'origin']);

  const cmd = [
    `node ${cascade} \\`,
    `    --remote ${origin} \\`,
    `    --gate 'node gate.mjs' \\`,
    `    --teams '{"_default":"your-org/release-managers"}' \\`,
    `    --resolve-timeout 60`,
  ].join('\n  ');

  console.log(`fixture ready → chain: master → ${RELEASE} → develop`);
  console.log(`origin: ${origin}`);
  console.log(`\nRun the cascade against it (a real, authenticated copilot must be on PATH):\n`);
  console.log(`  ${cmd}\n`);
  console.log(`Add --dry-run to rehearse without pushing. See ${join(here, 'README.md')}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
