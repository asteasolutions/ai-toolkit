import { test } from 'node:test';
import assert from 'node:assert/strict';
import { git, makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';
import { makeCopilotStub, resolveBody, malformedVerdictBody, hangBody } from './helpers/stubs.mjs';

/** A fixture whose single release branch conflicts with master on shared.txt. */
function conflictFixture() {
  return makeFixture({
    releaseBranches: ['5.5.0-team-gamma'],
    files: {
      master: { 'shared.txt': 'master version\n' },
      '5.5.0-team-gamma': { 'shared.txt': 'gamma version\n' },
    },
  });
}

/** @param {Awaited<ReturnType<typeof makeCopilotStub>>} stub */
function envWith(stub) {
  return { PATH: `${stub.binDir}:${process.env.PATH}` };
}

test('HIGH-confidence resolution passing the gate is committed and pushed', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true'],
    { env: envWith(stub) },
  );

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^✅ 5\.5\.0-team-gamma ← master — conflicts resolved \(1 file\)$/m);
  assert.match(stdout, /^✅ develop ← 5\.5\.0-team-gamma$/m);

  const { stdout: resolved } = await git(['show', '5.5.0-team-gamma:shared.txt'], {
    cwd: fixture.origin,
  });
  assert.equal(resolved, 'merged version\n');
  assert.doesNotMatch(resolved, /<{7}/);
  // the verdict file never lands in the committed tree
  await assert.rejects(git(['show', '5.5.0-team-gamma:.merge-verdict.json'], { cwd: fixture.origin }));
  // and the pushed tip is a proper merge commit following the convention
  const { stdout: subject } = await git(['log', '--format=%s', '-1', '5.5.0-team-gamma'], {
    cwd: fixture.origin,
  });
  assert.equal(subject.trim(), 'Merge master into 5.5.0-team-gamma [merge-cascade]');
});

/**
 * Asserts a resolution attempt failed the branch without touching it: gamma's
 * tip is still the team's own commit, develop was skipped, and the run exited
 * non-zero with a ❌ line matching the given reason.
 */
async function assertBranchFailed({ fixture, stdout, code }, reasonPattern) {
  assert.notEqual(code, 0, stdout);
  assert.match(stdout, reasonPattern);
  assert.match(stdout, /^⏭ develop — chain stopped at 5\.5\.0-team-gamma$/m);
  const { stdout: tip } = await git(['log', '--format=%s', '-1', '5.5.0-team-gamma'], {
    cwd: fixture.origin,
  });
  assert.equal(tip.trim(), 'seed 5.5.0-team-gamma', 'conflicted branch must be left untouched');
  assert.equal(
    await git(['show', '5.5.0-team-gamma:shared.txt'], { cwd: fixture.origin }).then((r) => r.stdout),
    'gamma version\n',
  );
}

test('a non-HIGH verdict fails the branch and stops the chain', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }, { confidence: 'LOW' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /^❌ 5\.5\.0-team-gamma ← master — resolution rejected: confidence LOW/m);
});

test('a malformed verdict fails the branch and stops the chain', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(malformedVerdictBody({ 'shared.txt': 'merged version\n' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /resolution rejected: verdict missing or unparseable/);
});

test('leftover conflict markers trip a guardrail', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(
    resolveBody({ 'shared.txt': '<<<<<<< HEAD\nmaster version\n=======\ngamma version\n>>>>>>> master\n' }),
  );
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /resolution rejected: conflict markers remain in shared\.txt/);
});

test('cleanly-merged files arriving alongside the conflict are not out-of-scope changes', async (t) => {
  // master changes shared.txt (conflicts) and adds clean.txt (merges cleanly).
  // When the merge stops on the conflict, clean.txt sits staged in the index —
  // legitimate merge content, not an agent edit.
  const fixture = await makeFixture({
    releaseBranches: ['5.5.0-team-gamma'],
    files: {
      master: { 'shared.txt': 'master version\n', 'clean.txt': 'clean change from master\n' },
      '5.5.0-team-gamma': { 'shared.txt': 'gamma version\n' },
    },
  });
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  assert.equal(code, 0, stdout);
  assert.doesNotMatch(stdout, /changes outside conflicted files/);
  assert.match(stdout, /^✅ 5\.5\.0-team-gamma ← master — conflicts resolved \(1 file\)$/m);
  const { stdout: clean } = await git(['show', '5.5.0-team-gamma:clean.txt'], { cwd: fixture.origin });
  assert.equal(clean, 'clean change from master\n');
});

test('the agent overwriting a cleanly-merged file trips the out-of-scope guardrail', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.5.0-team-gamma'],
    files: {
      master: { 'shared.txt': 'master version\n', 'clean.txt': 'clean change from master\n' },
      '5.5.0-team-gamma': { 'shared.txt': 'gamma version\n' },
    },
  });
  const stub = await makeCopilotStub(
    resolveBody({ 'shared.txt': 'merged version\n', 'clean.txt': 'agent tampering\n' }),
  );
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /resolution rejected: changes outside conflicted files: clean\.txt/);
});

test('editing a file that was not conflicted trips a guardrail', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(
    resolveBody({ 'shared.txt': 'merged version\n', 'sneaky.txt': 'unrelated edit\n' }),
  );
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /resolution rejected: changes outside conflicted files: sneaky\.txt/);
});

test('a verdict that omits a conflicted file trips a guardrail', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }, { coveredFiles: [] }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /resolution rejected: verdict does not cover shared\.txt/);
});

test('a HIGH resolution failing the gate fails the branch', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--gate', 'false'], { env: envWith(stub) });

  await assertBranchFailed({ fixture, stdout, code }, /^❌ 5\.5\.0-team-gamma ← master — gate failed/m);
});

test('the copilot subprocess gets the Copilot token but no push credential', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const { code, stdout } = await runCascade(['--remote', fixture.origin, '--gate', 'true'], {
    env: { ...envWith(stub), COPILOT_TOKEN: 'copilot-secret', GITHUB_TOKEN: 'push-secret', GH_TOKEN: 'push-secret' },
  });
  assert.equal(code, 0, stdout);

  const invocation = await stub.invocation();
  assert.equal(invocation.env.COPILOT_TOKEN, 'copilot-secret');
  assert.equal('GITHUB_TOKEN' in invocation.env, false, 'push credential must not reach the agent');
  assert.equal('GH_TOKEN' in invocation.env, false, 'push credential must not reach the agent');
});

test('the resolution prompt tells the agent not to leave merge/branch commentary', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(resolveBody({ 'shared.txt': 'merged version\n' }));
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  await runCascade(['--remote', fixture.origin, '--gate', 'true'], { env: envWith(stub) });

  const invocation = await stub.invocation();
  const prompt = invocation.argv[invocation.argv.indexOf('-p') + 1];
  assert.match(prompt, /do NOT add comments/i);
  assert.match(prompt, /which side a change came from/i);
});

test('a hanging resolution is killed at the timeout and fails the branch', async (t) => {
  const fixture = await conflictFixture();
  const stub = await makeCopilotStub(hangBody());
  t.after(fixture.cleanup);
  t.after(stub.cleanup);

  const started = process.hrtime.bigint();
  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true', '--resolve-timeout', '1'],
    { env: envWith(stub) },
  );
  const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;

  await assertBranchFailed({ fixture, stdout, code }, /^❌ 5\.5\.0-team-gamma ← master — resolution failed: timed out$/m);
  assert.ok(elapsedMs < 15000, `should be killed near the 1s timeout, took ${elapsedMs}ms`);
});
