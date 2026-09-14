import { test } from 'node:test';
import assert from 'node:assert/strict';
import { git, makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';
import { makeCopilotStub, makeGhStub, resolveBody } from './helpers/stubs.mjs';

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

test('a dry run reports what it would merge but pushes nothing to origin', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha'],
    files: {
      master: { 'master.txt': 'from master' },
      '5.3.0-team-alpha': { 'alpha.txt': 'alpha work' },
    },
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin, '--dry-run']);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /DRY RUN/);
  assert.match(stdout, /^✅ 5\.3\.0-team-alpha ← master — would merge$/m);
  assert.match(stdout, /^✅ develop ← 5\.3\.0-team-alpha — would merge$/m);

  // origin is untouched: the merge was never pushed
  assert.equal(await tipSubject(fixture.origin, '5.3.0-team-alpha'), 'seed 5.3.0-team-alpha');
  await assert.rejects(originFile(fixture.origin, '5.3.0-team-alpha', 'master.txt'));
  await assert.rejects(originFile(fixture.origin, 'develop', 'alpha.txt'));
});

test('a dry run rehearses AI resolution and reports where a PR would land, without opening one', async (t) => {
  const target = '5.5.0-team-gamma';
  const side = `auto-merge/${target}`;
  const fixture = await makeFixture({
    releaseBranches: [target],
    develop: false,
    files: {
      master: { 'shared.txt': 'master version\n' },
      [target]: { 'shared.txt': 'gamma version\n' },
    },
  });
  const copilot = await makeCopilotStub(resolveBody({ 'shared.txt': 'attempt\n' }, { confidence: 'LOW' }));
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(copilot.cleanup);
  t.after(gh.cleanup);

  const teams = JSON.stringify({ 'team-gamma': 'myorg/gamma', _default: 'myorg/release' });
  const { stdout, code } = await runCascade(
    ['--remote', fixture.origin, '--gate', 'true', '--teams', teams, '--dry-run'],
    { env: { PATH: `${copilot.binDir}:${gh.binDir}:${process.env.PATH}` } },
  );

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, new RegExp(`^❌ ${target} ← master — resolution rejected: confidence LOW; would open PR → review: team-gamma`, 'm'));

  // the AI really ran (full rehearsal)…
  assert.ok(await copilot.invocation(), 'copilot should have been invoked');
  // …but nothing was pushed or opened
  assert.deepEqual(await gh.calls(), []);
  await assert.rejects(git(['rev-parse', '--verify', side], { cwd: fixture.origin }));
});
