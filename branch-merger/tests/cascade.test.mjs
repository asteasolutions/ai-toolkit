import { test } from 'node:test';
import assert from 'node:assert/strict';
import { git, makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';

/** Reads a file's content from a branch tip on the origin repo. */
async function originFile(origin, branch, file) {
  const { stdout } = await git(['show', `${branch}:${file}`], { cwd: origin });
  return stdout;
}

test('pushed merges are real merge commits following the naming convention', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha'],
    files: {
      master: { 'master.txt': 'from master' },
      '5.3.0-team-alpha': { 'alpha.txt': 'alpha work' },
    },
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);
  assert.equal(code, 0, stdout);

  const { stdout: subject } = await git(['log', '--format=%s', '-1', '5.3.0-team-alpha'], {
    cwd: fixture.origin,
  });
  assert.equal(subject.trim(), 'Merge master into 5.3.0-team-alpha [merge-cascade]');
  const { stdout: parents } = await git(
    ['rev-list', '--parents', '-1', '5.3.0-team-alpha'],
    { cwd: fixture.origin },
  );
  assert.equal(parents.trim().split(' ').length, 3, 'tip should be a two-parent merge commit');
});

test('merge commits succeed on a machine with no git identity, as on a CI runner', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha'],
    files: {
      master: { 'master.txt': 'from master' },
      '5.3.0-team-alpha': { 'alpha.txt': 'alpha work' },
    },
  });
  t.after(fixture.cleanup);

  // user.useConfigOnly forbids the hostname-based ident fallback that makes
  // developer machines pass where CI runners (hostname domain "(none)") fail.
  const { stdout, code } = await runCascade(['--remote', fixture.origin], {
    env: {
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'user.useConfigOnly',
      GIT_CONFIG_VALUE_0: 'true',
    },
  });

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^✅ 5\.3\.0-team-alpha ← master$/m);
  assert.equal(await originFile(fixture.origin, '5.3.0-team-alpha', 'master.txt'), 'from master');
});

test('a branch already up to date with its predecessor gets no new commit and reports success', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha'],
    files: { '5.3.0-team-alpha': { 'alpha.txt': 'alpha work' } },
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^✅ 5\.3\.0-team-alpha ← master — already up to date, nothing merged$/m);
  const { stdout: subject } = await git(['log', '--format=%s', '-1', '5.3.0-team-alpha'], {
    cwd: fixture.origin,
  });
  assert.equal(subject.trim(), 'seed 5.3.0-team-alpha');
});

test('conflict stops the chain: earlier pushes stay, conflicted branch untouched, rest skipped', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha', '5.4.0-team-beta', '5.5.0-team-gamma'],
    files: {
      master: { 'shared.txt': 'master version\n' },
      '5.3.0-team-alpha': { 'alpha.txt': 'alpha work' },
      '5.4.0-team-beta': { 'beta.txt': 'beta work' },
      '5.5.0-team-gamma': { 'shared.txt': 'gamma version\n' },
    },
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.notEqual(code, 0, stdout);
  assert.match(stdout, /^✅ 5\.3\.0-team-alpha ← master$/m);
  assert.match(stdout, /^✅ 5\.4\.0-team-beta ← 5\.3\.0-team-alpha$/m);
  // no copilot on PATH in this scenario: the conflict cannot be resolved
  assert.match(stdout, /^❌ 5\.5\.0-team-gamma ← 5\.4\.0-team-beta — resolution failed: copilot not found$/m);
  assert.match(stdout, /^⏭ develop — chain stopped at 5\.5\.0-team-gamma$/m);

  // earlier merges were pushed and stay pushed
  assert.equal(await originFile(fixture.origin, '5.4.0-team-beta', 'shared.txt'), 'master version\n');
  // the conflicted branch was left exactly as the team pushed it
  assert.equal(await originFile(fixture.origin, '5.5.0-team-gamma', 'shared.txt'), 'gamma version\n');
  const { stdout: gammaTip } = await git(['log', '--format=%s', '-1', '5.5.0-team-gamma'], {
    cwd: fixture.origin,
  });
  assert.equal(gammaTip.trim(), 'seed 5.5.0-team-gamma');
  // downstream develop got nothing
  await assert.rejects(originFile(fixture.origin, 'develop', 'alpha.txt'));
});

test('clean chain: every branch receives its predecessor and is pushed', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha', '5.4.0-team-beta'],
    files: {
      master: { 'master.txt': 'from master' },
      '5.3.0-team-alpha': { 'alpha.txt': 'alpha work' },
      '5.4.0-team-beta': { 'beta.txt': 'beta work' },
    },
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^✅ 5\.3\.0-team-alpha ← master$/m);
  assert.match(stdout, /^✅ 5\.4\.0-team-beta ← 5\.3\.0-team-alpha$/m);
  assert.match(stdout, /^✅ develop ← 5\.4\.0-team-beta$/m);

  assert.equal(await originFile(fixture.origin, '5.3.0-team-alpha', 'master.txt'), 'from master');
  assert.equal(await originFile(fixture.origin, '5.4.0-team-beta', 'alpha.txt'), 'alpha work');
  assert.equal(await originFile(fixture.origin, 'develop', 'beta.txt'), 'beta work');
  assert.equal(await originFile(fixture.origin, 'develop', 'master.txt'), 'from master');
});
