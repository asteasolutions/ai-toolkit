import { test } from 'node:test';
import assert from 'node:assert/strict';
import { git, makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';
import { makeCopilotStub, makeGhStub, resolveBody } from './helpers/stubs.mjs';

const TARGET = '5.3.0-team-alpha';

/** master and the target both edit the manifest and its lockfile, so both conflict. */
function manifestAndLockFixture() {
  return makeFixture({
    releaseBranches: [TARGET],
    develop: false,
    files: {
      master: { 'package.json': 'master manifest\n', 'package-lock.json': 'master lock\n' },
      [TARGET]: { 'package.json': 'alpha manifest\n', 'package-lock.json': 'alpha lock\n' },
    },
  });
}

/** Content of a file at a branch tip on origin. */
async function originFile(origin, branch, file) {
  const { stdout } = await git(['show', `${branch}:${file}`], { cwd: origin });
  return stdout;
}

/** Subject of a branch's tip commit on origin. */
async function tipSubject(origin, branch) {
  const { stdout } = await git(['log', '--format=%s', '-1', branch], { cwd: origin });
  return stdout.trim();
}

function envWith(...bins) {
  return { PATH: `${bins.map((b) => b.binDir).join(':')}:${process.env.PATH}` };
}

test('a lockfile conflict is regenerated, not sent to the AI, and the regenerated lockfile is pushed', async (t) => {
  const fixture = await manifestAndLockFixture();
  const copilot = await makeCopilotStub(resolveBody({ 'package.json': 'merged manifest\n' }));
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);

  const { stdout, code } = await runCascade(
    [
      '--remote',
      fixture.origin,
      '--gate',
      'true',
      '--lockfiles',
      'package-lock.json',
      '--regenerate',
      'printf "regenerated lock\\n" > package-lock.json',
    ],
    { env: envWith(copilot) },
  );

  assert.equal(code, 0, stdout);
  assert.match(stdout, new RegExp(`^✅ ${TARGET} ← master`, 'm'));

  // the AI was asked to resolve only the manifest, never the lockfile
  const inv = await copilot.invocation();
  assert.ok(inv, 'copilot should have been invoked for the manifest');
  const prompt = inv.argv[inv.argv.indexOf('-p') + 1];
  assert.match(prompt, /package\.json/);
  assert.doesNotMatch(prompt, /package-lock\.json/);

  // the pushed merge carries the AI-merged manifest and the regenerated lockfile
  assert.equal(await originFile(fixture.origin, TARGET, 'package.json'), 'merged manifest\n');
  assert.equal(await originFile(fixture.origin, TARGET, 'package-lock.json'), 'regenerated lock\n');
});

test('a regenerate command that fails routes the branch to the PR failure path', async (t) => {
  const fixture = await manifestAndLockFixture();
  const copilot = await makeCopilotStub(resolveBody({ 'package.json': 'merged manifest\n' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(
    [
      '--remote',
      fixture.origin,
      '--gate',
      'true',
      '--lockfiles',
      'package-lock.json',
      '--regenerate',
      'exit 1',
    ],
    { env: envWith(copilot, gh) },
  );

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, new RegExp(`^❌ ${TARGET} ← master — lockfile regeneration failed`, 'm'));

  // failure route: attempt handed off as a PR, target itself untouched
  const create = (await gh.calls()).find((c) => c.argv[0] === 'pr' && c.argv[1] === 'create');
  assert.ok(create, 'expected a gh pr create');
  assert.equal(await tipSubject(fixture.origin, TARGET), `seed ${TARGET}`);
});

test('a lockfile conflict with no --regenerate fails report-only: no PR, chain stops, target untouched', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: [TARGET],
    develop: true,
    files: {
      master: { 'package.json': 'master manifest\n', 'package-lock.json': 'master lock\n' },
      [TARGET]: { 'package.json': 'alpha manifest\n', 'package-lock.json': 'alpha lock\n' },
    },
  });
  const copilot = await makeCopilotStub(resolveBody({ 'package.json': 'merged manifest\n' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true', '--lockfiles', 'package-lock.json'],
    { env: envWith(copilot, gh) },
  );

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, new RegExp(`^❌ ${TARGET} ← master — lockfile conflict with no --regenerate configured`, 'm'));
  assert.match(stdout, /^⏭ develop — chain stopped at 5\.3\.0-team-alpha$/m);

  // never invoked the AI, never opened a PR, left the target as the team pushed it
  assert.equal(await copilot.invocation(), null);
  assert.deepEqual(await gh.calls(), []);
  assert.equal(await tipSubject(fixture.origin, TARGET), `seed ${TARGET}`);
});
