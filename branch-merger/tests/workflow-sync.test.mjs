import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// merge-cascade.yml exists in two real copies: .github/workflows/ (GitHub Actions
// does not follow symlinked workflow files) and this package (so it stays
// self-contained when exported). This test keeps the two from drifting apart.

const here = path.dirname(fileURLToPath(import.meta.url));
const packageCopy = path.join(here, '..', 'merge-cascade.yml');
const workflowCopy = path.join(here, '..', '..', '.github', 'workflows', 'merge-cascade.yml');

test('merge-cascade.yml is in sync with .github/workflows/', {
  // In a standalone export of branch-merger/ there is no .github/workflows copy.
  skip: !existsSync(workflowCopy) && 'no .github/workflows copy (standalone export)',
}, async () => {
  const [packaged, active] = await Promise.all([
    readFile(packageCopy, 'utf8'),
    readFile(workflowCopy, 'utf8'),
  ]);
  assert.equal(
    packaged,
    active,
    'branch-merger/merge-cascade.yml differs from .github/workflows/merge-cascade.yml — ' +
      'copy the edited one over the other to bring them back in sync',
  );
});
