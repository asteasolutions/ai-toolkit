import { test } from 'node:test';
import assert from 'node:assert/strict';
import { git, makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';
import { makeCopilotStub, makeGhStub, resolveBody } from './helpers/stubs.mjs';

const TARGET = '5.5.0-team-gamma';
const SIDE = `auto-merge/${TARGET}`;

/** master and the single release branch both edit shared.txt, so they conflict. */
function conflictFixture() {
  return makeFixture({
    releaseBranches: [TARGET],
    files: {
      master: { 'shared.txt': 'master version\n' },
      [TARGET]: { 'shared.txt': 'gamma version\n' },
    },
  });
}

/** PATH with both stubs winning over anything ambient. */
function envWith(copilot, gh) {
  return { PATH: `${copilot.binDir}:${gh.binDir}:${process.env.PATH}` };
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

test('a rejected attempt is pushed to a side branch and opened as a PR into the target', async (t) => {
  const fixture = await conflictFixture();
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempted merge\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true'],
    { env: envWith(copilot, gh) },
  );

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, new RegExp(`^❌ ${TARGET} ← master — resolution rejected: confidence LOW`, 'm'));
  assert.match(stdout, /^⏭ develop — chain stopped/m);

  // the AI's attempt landed on the side branch, not the target
  assert.equal(await originFile(fixture.origin, SIDE, 'shared.txt'), 'attempted merge\n');
  assert.equal(await tipSubject(fixture.origin, TARGET), `seed ${TARGET}`);
  assert.equal(await originFile(fixture.origin, TARGET, 'shared.txt'), 'gamma version\n');

  // a PR was opened into the target from the side branch, carrying the why + suspect files
  const calls = await gh.calls();
  const create = calls.find((c) => c.argv[0] === 'pr' && c.argv[1] === 'create');
  assert.ok(create, `expected a gh pr create; got ${JSON.stringify(calls)}`);
  assert.equal(create.argv[create.argv.indexOf('--base') + 1], TARGET);
  assert.equal(create.argv[create.argv.indexOf('--head') + 1], SIDE);
  assert.match(create.body, /shared\.txt/);
  assert.match(create.body, /confidence LOW/);
});

test('a HIGH resolution that fails the gate is also routed to a PR, noting the gate failure', async (t) => {
  const fixture = await conflictFixture();
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'false'],
    { env: envWith(copilot, gh) },
  );

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, new RegExp(`^❌ ${TARGET} ← master — gate failed`, 'm'));

  assert.equal(await originFile(fixture.origin, SIDE, 'shared.txt'), 'merged version\n');
  assert.equal(await tipSubject(fixture.origin, TARGET), `seed ${TARGET}`);

  const create = (await gh.calls()).find((c) => c.argv[0] === 'pr' && c.argv[1] === 'create');
  assert.ok(create, 'expected a gh pr create');
  assert.equal(create.argv[create.argv.indexOf('--base') + 1], TARGET);
  assert.match(create.body, /gate failed/);
  assert.match(create.body, /shared\.txt/);
});

test('branches downstream of the PR handoff are skipped and left untouched', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: [TARGET, '5.6.0-team-delta'],
    files: {
      master: { 'shared.txt': 'master version\n' },
      [TARGET]: { 'shared.txt': 'gamma version\n' },
      '5.6.0-team-delta': { 'delta.txt': 'delta work\n' },
    },
  });
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempted merge\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(copilot, gh) });

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, /^⏭ 5\.6\.0-team-delta — chain stopped at 5\.5\.0-team-gamma$/m);
  assert.match(stdout, /^⏭ develop — chain stopped at 5\.5\.0-team-gamma$/m);
  // the downstream release branch never received anything
  assert.equal(await tipSubject(fixture.origin, '5.6.0-team-delta'), 'seed 5.6.0-team-delta');
  await assert.rejects(originFile(fixture.origin, '5.6.0-team-delta', 'shared.txt'));
  // and only one PR was opened — for the branch that actually failed
  const creates = (await gh.calls()).filter((c) => c.argv[0] === 'pr' && c.argv[1] === 'create');
  assert.equal(creates.length, 1);
  assert.equal(creates[0].argv[creates[0].argv.indexOf('--base') + 1], TARGET);
});

test('a failing gh pr create surfaces the gh error detail on the report line', async (t) => {
  const fixture = await conflictFixture();
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempted merge\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub({ createError: "Could not resolve to a node with the global id of 'myorg/release-managers'" });
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(copilot, gh) });

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, /PR creation failed: gh error: Could not resolve to a node with the global id of 'myorg\/release-managers' \(attempt pushed to auto-merge\/5\.5\.0-team-gamma\)/);
});

test('an unresolvable reviewer does not fail the PR open — it surfaces as a warning', async (t) => {
  const fixture = await conflictFixture();
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempted merge\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub({ reviewerError: "Could not resolve to a node with the global id of 'myorg/release-managers'" });
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const teams = JSON.stringify({ _default: 'myorg/release-managers' });
  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true', '--teams', teams],
    { env: envWith(copilot, gh) },
  );

  assert.notEqual(code, 0, stdout);
  assert.doesNotMatch(stdout, /PR creation failed/);
  assert.match(
    stdout,
    /PR opened: https:\/\/github\.example\/pr\/1 → review: _default \(⚠ reviewer request failed: gh error: Could not resolve to a node with the global id of 'myorg\/release-managers'\)/,
  );
});

test('a second run with the failure still present updates the PR instead of opening a duplicate', async (t) => {
  const fixture = await conflictFixture();
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(gh.cleanup);

  const args = ['--remote', fixture.origin, '--gate', 'true'];
  // The stub bin dir is reused across both runs, so the second run's gh sees the first run's PR.
  const first = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt one\n' }, { confidence: 'LOW' }));
  t.after(first.cleanup);
  const run1 = await runCascade(args, { env: envWith(first, gh) });
  assert.match(run1.stdout, /PR opened: /);

  const second = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt two\n' }, { confidence: 'LOW' }));
  t.after(second.cleanup);
  const run2 = await runCascade(args, { env: envWith(second, gh) });
  assert.match(run2.stdout, /PR updated: #\d+/);

  const calls = await gh.calls();
  assert.equal(calls.filter((c) => c.argv[0] === 'pr' && c.argv[1] === 'create').length, 1, 'exactly one PR ever created');
  assert.equal(calls.filter((c) => c.argv[0] === 'pr' && c.argv[1] === 'edit').length, 1, 'second run edits it');
  // the side branch reflects the latest attempt
  assert.equal(await originFile(fixture.origin, SIDE, 'shared.txt'), 'attempt two\n');
});
