import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';
import { makeCopilotStub, makeGhStub, resolveBody } from './helpers/stubs.mjs';

/** master and the target both edit shared.txt, so merging master into target conflicts. */
function conflictFixture(target, { develop = false } = {}) {
  return makeFixture({
    releaseBranches: [target],
    develop,
    files: {
      master: { 'shared.txt': 'master version\n' },
      [target]: { 'shared.txt': `${target} version\n` },
    },
  });
}

/** PATH with both stubs winning over anything ambient. */
function envWith(copilot, gh) {
  return { PATH: `${copilot.binDir}:${gh.binDir}:${process.env.PATH}` };
}

/** The recorded gh call that created (or edited) the PR. */
function prCall(calls, sub) {
  return calls.find((c) => c.argv[0] === 'pr' && c.argv[1] === sub);
}

/** Values of a repeated flag (e.g. every --reviewer) in an argv. */
function flagValues(argv, name) {
  return argv.flatMap((a, i) => (argv[i - 1] === name ? [a] : []));
}

test('a failure PR routes review to the team whose suffix matches the branch', async (t) => {
  const target = '5.4.0-feature-team-beta';
  const fixture = await conflictFixture(target);
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const teams = JSON.stringify({ 'team-beta': 'myorg/beta', _default: 'myorg/release' });
  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true', '--teams', teams],
    { env: envWith(copilot, gh) },
  );

  assert.notEqual(code, 0, stdout);
  const calls = await gh.calls();
  assert.ok(prCall(calls, 'create'), 'expected a gh pr create');
  const review = prCall(calls, 'edit');
  assert.ok(review, 'expected a gh pr edit requesting review');
  assert.deepEqual(flagValues(review.argv, '--add-reviewer'), ['myorg/beta']);
  // the report names where the failure was routed
  assert.match(stdout, /review: team-beta/);
});

test('an unknown suffix falls back to the _default reviewers (list supported)', async (t) => {
  const target = '5.4.0-team-unknown';
  const fixture = await conflictFixture(target);
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const teams = JSON.stringify({ 'team-beta': 'myorg/beta', _default: ['myorg/release-a', 'myorg/release-b'] });
  const { stdout } = await runCascade(['--remote', fixture.origin, '--gate', 'true', '--teams', teams], {
    env: envWith(copilot, gh),
  });

  const calls = await gh.calls();
  assert.ok(prCall(calls, 'create'), 'expected a gh pr create');
  const review = prCall(calls, 'edit');
  assert.ok(review, 'expected a gh pr edit requesting review');
  assert.deepEqual(flagValues(review.argv, '--add-reviewer'), ['myorg/release-a', 'myorg/release-b']);
  assert.match(stdout, /review: _default/);
});

test('a conflict merging into develop routes to _default', async (t) => {
  const fixture = await makeFixture({
    develop: true,
    files: { master: { 'shared.txt': 'master version\n' }, develop: { 'shared.txt': 'develop version\n' } },
  });
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const teams = JSON.stringify({ 'team-beta': 'myorg/beta', _default: 'myorg/release' });
  const { stdout } = await runCascade(['--remote', fixture.origin, '--gate', 'true', '--teams', teams], {
    env: envWith(copilot, gh),
  });

  const calls = await gh.calls();
  const create = prCall(calls, 'create');
  assert.ok(create, 'expected a gh pr create');
  assert.equal(create.argv[create.argv.indexOf('--base') + 1], 'develop');
  const review = prCall(calls, 'edit');
  assert.ok(review, 'expected a gh pr edit requesting review');
  assert.deepEqual(flagValues(review.argv, '--add-reviewer'), ['myorg/release']);
  assert.match(stdout, /review: _default/);
});

test('with no --teams mapping the PR is still created, no reviewer requested, warning in the report', async (t) => {
  const target = '5.4.0-feature-team-beta';
  const fixture = await conflictFixture(target);
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], {
    env: envWith(copilot, gh),
  });

  assert.notEqual(code, 0, stdout);
  const create = prCall(await gh.calls(), 'create');
  assert.ok(create, 'expected a gh pr create even without a mapping');
  assert.deepEqual(flagValues(create.argv, '--reviewer'), []);
  assert.match(stdout, /⚠ no --teams mapping configured/);
});

test('a malformed --teams value warns and requests no reviewer, without crashing', async (t) => {
  const target = '5.4.0-feature-team-beta';
  const fixture = await conflictFixture(target);
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true', '--teams', 'not json {'], {
    env: envWith(copilot, gh),
  });

  assert.notEqual(code, 0, stdout);
  const create = prCall(await gh.calls(), 'create');
  assert.ok(create, 'expected a gh pr create despite the bad mapping');
  assert.deepEqual(flagValues(create.argv, '--reviewer'), []);
  assert.match(stdout, /⚠ team mapping is not valid JSON/);
});
