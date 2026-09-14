import { execFileSync } from 'node:child_process';
import { chmod, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Generates a scenario-controlled `copilot` executable in its own bin dir,
 * to be prepended to PATH when spawning the cascade. Every invocation is
 * recorded (argv, env, cwd) before the scenario body runs; the body is
 * CommonJS source executed with cwd = the cascade's workdir.
 *
 * @param {string} body scenario JS (CommonJS), e.g. resolve files + write verdict
 * @returns {Promise<{
 *   binDir: string,
 *   invocation: () => Promise<{ argv: string[], env: Record<string, string>, cwd: string } | null>,
 *   cleanup: () => Promise<void>,
 * }>}
 */
export async function makeCopilotStub(body) {
  const binDir = await mkdtemp(join(tmpdir(), 'cascade-stub-'));
  const logPath = join(binDir, 'invocation.json');
  const script = `#!/usr/bin/env node
const fs = require('node:fs');
fs.writeFileSync(${JSON.stringify(logPath)}, JSON.stringify({
  argv: process.argv.slice(2),
  env: process.env,
  cwd: process.cwd(),
}));
${body}
`;
  const stubPath = join(binDir, 'copilot');
  await writeFile(stubPath, script);
  await chmod(stubPath, 0o755);

  return {
    binDir,
    invocation: async () => {
      try {
        return JSON.parse(await readFile(logPath, 'utf8'));
      } catch {
        return null;
      }
    },
    cleanup: () => rm(binDir, { recursive: true, force: true }),
  };
}

/**
 * Generates a scenario-controlled `gh` executable in its own bin dir. It fakes
 * just the PR surface the cascade uses: `pr list --json number` reports whatever
 * PRs earlier `pr create` calls in the same bin dir have opened (so a second run
 * sees the first run's PR), `pr create` allocates a number and prints a URL, and
 * `pr edit` is a no-op. Every call is recorded with its resolved body text.
 *
 * With `createError` set, `pr create` instead writes that message to stderr and
 * exits 1. With `reviewerError` set, any `pr edit` carrying `--add-reviewer`
 * fails that way — the shape of an unresolvable reviewer from a bad --teams entry.
 *
 * @param {{ createError?: string, reviewerError?: string }} [opts]
 * @returns {Promise<{
 *   binDir: string,
 *   calls: () => Promise<Array<{ argv: string[], body: string | null }>>,
 *   cleanup: () => Promise<void>,
 * }>}
 */
export async function makeGhStub({ createError = null, reviewerError = null } = {}) {
  const binDir = await mkdtemp(join(tmpdir(), 'cascade-gh-'));
  const logPath = join(binDir, 'gh-calls.json');
  const statePath = join(binDir, 'gh-state.json');
  const script = `#!/usr/bin/env node
const fs = require('node:fs');
const argv = process.argv.slice(2);
const read = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return d; } };
const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };

let body = null;
const bodyFile = flag('--body-file');
if (bodyFile) body = fs.readFileSync(bodyFile, 'utf8');
else if (flag('--body') !== undefined) body = flag('--body');

const calls = read(${JSON.stringify(logPath)}, []);
calls.push({ argv, body });
fs.writeFileSync(${JSON.stringify(logPath)}, JSON.stringify(calls));

const state = read(${JSON.stringify(statePath)}, { prs: {} });
const [group, sub] = argv;
if (group === 'pr' && sub === 'list') {
  const num = state.prs[flag('--head')];
  process.stdout.write(JSON.stringify(num ? [{ number: num }] : []));
} else if (group === 'pr' && sub === 'edit') {
  const reviewerError = ${JSON.stringify(reviewerError)};
  if (reviewerError && argv.includes('--add-reviewer')) {
    process.stderr.write(reviewerError + '\\n');
    process.exit(1);
  }
} else if (group === 'pr' && sub === 'create') {
  const createError = ${JSON.stringify(createError)};
  if (createError) {
    process.stderr.write(createError + '\\n');
    process.exit(1);
  }
  const next = Math.max(0, ...Object.values(state.prs)) + 1;
  state.prs[flag('--head')] = next;
  fs.writeFileSync(${JSON.stringify(statePath)}, JSON.stringify(state));
  process.stdout.write('https://github.example/pr/' + next + '\\n');
}
process.exit(0);
`;
  const stubPath = join(binDir, 'gh');
  await writeFile(stubPath, script);
  await chmod(stubPath, 0o755);

  return {
    binDir,
    calls: async () => {
      try {
        return JSON.parse(await readFile(logPath, 'utf8'));
      } catch {
        return [];
      }
    },
    cleanup: () => rm(binDir, { recursive: true, force: true }),
  };
}

/** Isolates racer git commands from the developer's real config, like the fixture helper. */
const GIT_ISOLATION = {
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_COUNT: '0', // drop env-injected command-line config (IDE sandboxes set safe.bareRepository)
  GIT_AUTHOR_NAME: 'racer',
  GIT_AUTHOR_EMAIL: 'racer@test',
  GIT_COMMITTER_NAME: 'racer',
  GIT_COMMITTER_EMAIL: 'racer@test',
};

/**
 * Generates a `git` executable that simulates a push race: another team's commit
 * lands on the target branch of origin between the cascade's clone and its push.
 * The shim delegates every git call to the real binary unchanged — except that on
 * a `push`, it first advances origin's target (a fresh racing commit pushed from a
 * side clone) so the cascade's own push is rejected non-fast-forward.
 *
 * With `mode: 'once'` only the first push races (the cascade's retry then wins);
 * with `mode: 'always'` every push races (the retry is rejected too). Prepend the
 * returned binDir to PATH so this git wins over the real one.
 *
 * @param {{ origin: string, target: string, mode: 'once' | 'always' }} opts
 * @returns {Promise<{ binDir: string, cleanup: () => Promise<void> }>}
 */
export async function makeGitRaceStub({ origin, target, mode }) {
  const realGit = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  const binDir = await mkdtemp(join(tmpdir(), 'cascade-race-'));
  const racer = join(binDir, 'racer');
  const markerPath = join(binDir, 'raced.marker');
  const counterPath = join(binDir, 'counter');
  const gitEnv = { ...process.env, ...GIT_ISOLATION };
  execFileSync(realGit, ['clone', '--quiet', origin, racer], { env: gitEnv });

  const script = `#!/usr/bin/env node
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const REAL_GIT = ${JSON.stringify(realGit)};
const RACER = ${JSON.stringify(racer)};
const TARGET = ${JSON.stringify(target)};
const MODE = ${JSON.stringify(mode)};
const MARKER = ${JSON.stringify(markerPath)};
const COUNTER = ${JSON.stringify(counterPath)};
const GIT_ENV = { ...process.env, ${Object.entries(GIT_ISOLATION)
    .map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`)
    .join(', ')} };
const argv = process.argv.slice(2);

function advance() {
  let n = 0;
  try { n = JSON.parse(fs.readFileSync(COUNTER, 'utf8')); } catch {}
  const run = (args) => execFileSync(REAL_GIT, args, { cwd: RACER, env: GIT_ENV, stdio: 'ignore' });
  run(['fetch', '--quiet', 'origin']);
  run(['checkout', '-B', TARGET, 'origin/' + TARGET]);
  fs.writeFileSync(RACER + '/racing-' + n + '.txt', 'racing team work ' + n + '\\n');
  run(['add', '--all']);
  run(['commit', '-m', 'racing commit ' + n]);
  run(['push', '--quiet', 'origin', TARGET]);
  fs.writeFileSync(COUNTER, JSON.stringify(n + 1));
}

if (argv.includes('push') && (MODE === 'always' || !fs.existsSync(MARKER))) {
  advance();
  if (MODE === 'once') fs.writeFileSync(MARKER, '1');
}
const res = spawnSync(REAL_GIT, argv, { cwd: process.cwd(), env: process.env, stdio: 'inherit' });
process.exit(res.status ?? 1);
`;
  const stubPath = join(binDir, 'git');
  await writeFile(stubPath, script);
  await chmod(stubPath, 0o755);

  return { binDir, cleanup: () => rm(binDir, { recursive: true, force: true }) };
}

/** A stub body that resolves the files but writes an unparseable verdict. */
export function malformedVerdictBody(files) {
  return `
const fsx = require('node:fs');
for (const [path, content] of Object.entries(${JSON.stringify(files)})) {
  fsx.writeFileSync(path, content);
}
fsx.writeFileSync('.merge-verdict.json', 'not valid json {');
`;
}

/** A stub body that records its invocation, then hangs, to exercise the timeout. */
export function hangBody() {
  return `setInterval(() => {}, 1e9);`;
}

/** A stub body that resolves the given files and writes a verdict. */
export function resolveBody(files, { confidence = 'HIGH', coveredFiles = null } = {}) {
  return `
const fsx = require('node:fs');
const resolved = ${JSON.stringify(files)};
for (const [path, content] of Object.entries(resolved)) {
  fsx.writeFileSync(path, content);
}
fsx.writeFileSync('.merge-verdict.json', JSON.stringify({
  confidence: ${JSON.stringify(confidence)},
  files: (${JSON.stringify(coveredFiles)} ?? Object.keys(resolved)).map((path) => ({
    path,
    confidence: ${JSON.stringify(confidence)},
    reasoning: 'stub resolution',
  })),
}));
`;
}
