import { test } from 'node:test';
import assert from 'node:assert/strict';
import { git, makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';
import { makeGhStub, makeGitRaceStub } from './helpers/stubs.mjs';

const TARGET = '5.3.0-team-alpha';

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

/** PATH with the racing git winning over the real one. */
function envWith(race) {
  return { PATH: `${race.binDir}:${process.env.PATH}` };
}

test('a push race is retried once on the new tip: the merge and the racing commit both land, ✅, exit 0', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: [TARGET],
    develop: false,
    files: {
      master: { 'master.txt': 'from master' },
      [TARGET]: { 'alpha.txt': 'alpha work' },
    },
  });
  const race = await makeGitRaceStub({ origin: fixture.origin, target: TARGET, mode: 'once' });
  t.after(fixture.cleanup);
  t.after(race.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin], { env: envWith(race) });

  assert.equal(code, 0, stdout);
  assert.match(stdout, new RegExp(`^✅ ${TARGET} ← master`, 'm'));

  // the redone merge landed on top of the racing team's commit — both are present
  assert.equal(await originFile(fixture.origin, TARGET, 'master.txt'), 'from master');
  assert.equal(await originFile(fixture.origin, TARGET, 'racing-0.txt'), 'racing team work 0\n');
  assert.equal(await tipSubject(fixture.origin, TARGET), `Merge master into ${TARGET} [merge-cascade]`);
});

test('a branch that moves again during the retry is report-only: ❌ branch moved, no PR, downstream ⏭, exit non-zero', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: [TARGET],
    files: {
      master: { 'master.txt': 'from master' },
      [TARGET]: { 'alpha.txt': 'alpha work' },
    },
  });
  const race = await makeGitRaceStub({ origin: fixture.origin, target: TARGET, mode: 'always' });
  const gh = await makeGhStub();
  t.after(fixture.cleanup);
  t.after(race.cleanup);
  t.after(gh.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin], {
    env: { PATH: `${race.binDir}:${gh.binDir}:${process.env.PATH}` },
  });

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, new RegExp(`^❌ ${TARGET} ← master — branch moved`, 'm'));
  assert.match(stdout, /^⏭ develop — chain stopped at 5\.3\.0-team-alpha$/m);

  // no PR handoff — the attempt was stale against the moving tip
  assert.deepEqual(await gh.calls(), []);
  // the target holds only the racing team's commits; our merge never landed
  await assert.rejects(originFile(fixture.origin, TARGET, 'master.txt'));
  assert.equal(await tipSubject(fixture.origin, TARGET), 'racing commit 1');
  // develop never received anything downstream of the broken link
  await assert.rejects(originFile(fixture.origin, 'develop', 'alpha.txt'));
});
