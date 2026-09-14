import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFixture } from './helpers/fixture.mjs';
import { runCascade } from './helpers/cli.mjs';

test('orders unreleased release branches numerically and excludes released versions', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha', '5.4.0-team-beta', '6.3.0-team-alpha', '5.10.0-team-gamma'],
    tags: ['v5.3.0'],
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(
    stdout,
    /^chain: master → 5\.4\.0-team-beta → 5\.10\.0-team-gamma → 6\.3\.0-team-alpha → develop$/m,
  );
});

test('ignores branches that do not match the release pattern', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.4.0-team-beta'],
    extraBranches: ['feature/import-fix', '5.3-team-x', 'hotfix-5.3.0'],
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^chain: master → 5\.4\.0-team-beta → develop$/m);
});

test('when every release branch is already released the chain is master → develop', async (t) => {
  const fixture = await makeFixture({
    releaseBranches: ['5.3.0-team-alpha'],
    tags: ['v5.3.0'],
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^chain: master → develop$/m);
});

test('with no release branches the chain is master → develop', async (t) => {
  const fixture = await makeFixture();
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^chain: master → develop$/m);
});

test('a repo whose main branch is main heads the chain with main', async (t) => {
  const fixture = await makeFixture({
    mainBranch: 'main',
    releaseBranches: ['5.4.0-team-beta'],
  });
  t.after(fixture.cleanup);

  const { stdout, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 0, stdout);
  assert.match(stdout, /^chain: main → 5\.4\.0-team-beta → develop$/m);
});

test('a repo with both main and master fails before merging anything', async (t) => {
  const fixture = await makeFixture({ extraBranches: ['main'] });
  t.after(fixture.cleanup);

  const { stdout, stderr, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 1, stdout);
  assert.match(stderr, /ambiguous main branch: origin has both "main" and "master"/);
  assert.doesNotMatch(stdout, /^chain:/m);
});

test('a repo with neither main nor master fails before merging anything', async (t) => {
  const fixture = await makeFixture({ mainBranch: 'trunk' });
  t.after(fixture.cleanup);

  const { stdout, stderr, code } = await runCascade(['--remote', fixture.origin]);

  assert.equal(code, 1, stdout);
  assert.match(stderr, /no main branch: origin has neither "main" nor "master"/);
  assert.doesNotMatch(stdout, /^chain:/m);
});
