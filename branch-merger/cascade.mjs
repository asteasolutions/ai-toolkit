#!/usr/bin/env node
// Weekly release-branch merge cascade. Portable single-file script: Node built-ins only.

import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { promisify, parseArgs } from 'node:util';

const execFileP = promisify(execFile);

const RELEASE_BRANCH = /^(\d+)\.(\d+)\.(\d+)-.+$/;
const RELEASE_TAG = /^v?(\d+)\.(\d+)\.(\d+)$/;
// The agent's verdict; read for guardrails and the PR body, never committed.
const VERDICT_FILE = '.merge-verdict.json';

/** @param {string[]} args @param {{ cwd?: string }} [opts] */
async function git(args, { cwd } = {}) {
  const { stdout } = await execFileP('git', args, { cwd });
  return stdout;
}

/** @param {RegExp} pattern @param {string} name @returns {number[] | null} [major, minor, patch] */
function parseVersion(pattern, name) {
  const match = pattern.exec(name);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** @param {number[]} a @param {number[]} b */
function compareVersions(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

/** @param {string} workdir @returns {Promise<string[]>} branch names on origin */
async function listBranches(workdir) {
  const out = await git(['branch', '--remotes', '--format=%(refname:short)'], { cwd: workdir });
  return out
    .split('\n')
    .filter((ref) => ref.startsWith('origin/') && !ref.includes('HEAD'))
    .map((ref) => ref.replace('origin/', ''));
}

/**
 * The chain head is whichever of main/master exists on origin. A repo with both
 * is usually mid-migration and merging into the wrong one is silent damage, so
 * both-present is as fatal as neither-present.
 * @param {string[]} branches
 * @returns {string}
 */
function detectMainBranch(branches) {
  const candidates = ['main', 'master'].filter((name) => branches.includes(name));
  if (candidates.length === 1) return candidates[0];
  throw new Error(
    candidates.length === 0
      ? 'no main branch: origin has neither "main" nor "master"'
      : 'ambiguous main branch: origin has both "main" and "master"',
  );
}

/** @param {string} workdir @param {string} mainBranch @returns {Promise<number[] | null>} highest released version reachable from the main branch */
async function latestReleasedVersion(workdir, mainBranch) {
  const out = await git(['tag', '--merged', `origin/${mainBranch}`], { cwd: workdir });
  const versions = out
    .split('\n')
    .map((tag) => parseVersion(RELEASE_TAG, tag.trim()))
    .filter((v) => v !== null);
  if (versions.length === 0) return null;
  return versions.sort(compareVersions).at(-1) ?? null;
}

/**
 * The merge chain: the main branch, then unreleased release branches in version
 * order, then develop as the tail.
 * @param {string[]} branches
 * @param {number[] | null} released highest released version, or null when none
 * @param {string} mainBranch
 * @returns {string[]}
 */
function computeChain(branches, released, mainBranch) {
  const releaseBranches = branches
    .map((name) => ({ name, version: parseVersion(RELEASE_BRANCH, name) }))
    .filter((b) => b.version !== null)
    .filter((b) => released === null || compareVersions(/** @type {number[]} */ (b.version), released) > 0)
    .sort((a, b) => compareVersions(/** @type {number[]} */ (a.version), /** @type {number[]} */ (b.version)))
    .map((b) => b.name);

  const chain = [mainBranch, ...releaseBranches];
  if (branches.includes('develop')) chain.push('develop');
  return chain;
}

async function main() {
  const { values } = parseArgs({
    options: {
      remote: { type: 'string' },
      gate: { type: 'string' },
      'resolve-timeout': { type: 'string' },
      teams: { type: 'string' },
      lockfiles: { type: 'string' },
      regenerate: { type: 'string' },
      'dry-run': { type: 'boolean' },
    },
  });
  if (!values.remote) {
    console.error(
      'usage: cascade.mjs --remote <url-or-path> [--gate <command>] [--resolve-timeout <seconds>] [--teams <json>] [--lockfiles <csv>] [--regenerate <command>] [--dry-run]',
    );
    process.exit(2);
  }
  const opts = {
    gate: values.gate,
    resolveTimeoutMs: Number(values['resolve-timeout'] ?? 1200) * 1000,
    teams: parseTeams(values.teams),
    lockfiles: (values.lockfiles ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
    regenerate: values.regenerate,
    dryRun: values['dry-run'] ?? false,
  };

  const workdir = await mkdtemp(join(tmpdir(), 'cascade-work-'));
  try {
    await git(['clone', '--quiet', values.remote, workdir]);
    // CI runners have no git identity and cannot auto-detect one from their
    // hostname; without this, every merge commit dies with "empty ident name".
    await git(['config', 'user.name', 'branch-merger-bot'], { cwd: workdir });
    await git(['config', 'user.email', 'branch-merger-bot@noreply.github.com'], { cwd: workdir });
    const branches = await listBranches(workdir);
    const mainBranch = detectMainBranch(branches);
    const released = await latestReleasedVersion(workdir, mainBranch);
    const chain = computeChain(branches, released, mainBranch);
    if (opts.dryRun) console.log('DRY RUN — no branches will be pushed and no PRs will be created');
    console.log(`chain: ${chain.join(' → ')}`);
    const completed = await walkChain(chain, workdir, opts);
    if (!completed) process.exitCode = 1;
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}

/**
 * Merges each chain element into its successor and pushes the result.
 * Stops at the first branch that cannot be merged; downstream branches are
 * skipped so they never receive content that bypassed the broken link.
 * @param {string[]} chain
 * @param {string} workdir
 * @param {Opts} opts
 * @returns {Promise<boolean>} true when the whole chain completed
 */
async function walkChain(chain, workdir, opts) {
  for (let i = 1; i < chain.length; i++) {
    const source = chain[i - 1];
    const target = chain[i];
    // The chain head is never written to, so its remote-tracking ref is the
    // truth; every later source was itself just updated locally.
    const sourceRef = source === chain[0] ? `origin/${source}` : source;

    const fail = (/** @type {string} */ reason) => {
      console.log(`❌ ${target} ← ${source} — ${reason}`);
      for (const skipped of chain.slice(i + 1)) {
        console.log(`⏭ ${skipped} — chain stopped at ${target}`);
      }
      return false;
    };
    const reportSuccess = (/** @type {number} */ resolvedCount) => {
      const note = opts.dryRun
        ? ` — would merge${resolvedCount ? ` (${resolvedCount} conflict${resolvedCount === 1 ? '' : 's'} resolved)` : ''}`
        : resolvedCount
          ? ` — conflicts resolved (${resolvedCount} file${resolvedCount === 1 ? '' : 's'})`
          : '';
      console.log(`✅ ${target} ← ${source}${note}`);
    };

    let outcome = await mergeInto(workdir, { source, sourceRef, target }, opts);
    if (outcome.upToDate) {
      console.log(`✅ ${target} ← ${source} — already up to date, nothing merged`);
      continue;
    }
    if (!outcome.ready) return fail(outcome.reason);

    if (await tryPush(workdir, target, opts.dryRun)) {
      reportSuccess(outcome.resolvedCount);
      continue;
    }

    // The target moved under us. Redo the whole merge on the new tip once, then
    // push again; a second rejection is stale against that tip, so report-only.
    await git(['fetch', '--quiet', 'origin'], { cwd: workdir });
    await git(['reset', '--hard', `origin/${target}`], { cwd: workdir });
    outcome = await mergeInto(workdir, { source, sourceRef, target }, opts);
    if (outcome.upToDate) {
      console.log(`✅ ${target} ← ${source} — already up to date, nothing merged`);
      continue;
    }
    if (!outcome.ready) return fail(outcome.reason);
    if (!(await tryPush(workdir, target, opts.dryRun))) {
      return fail('branch moved: push rejected again after retry');
    }
    reportSuccess(outcome.resolvedCount);
  }
  return true;
}

/**
 * @typedef {(
 *   | { ready: true, upToDate: false, resolvedCount: number }
 *   | { ready: false, upToDate: true }
 *   | { ready: false, upToDate: false, reason: string }
 * )} MergeOutcome
 */

/**
 * Merges source into the currently-checked-out-or-to-be-checked-out target,
 * resolving conflicts through the agent + guardrails + gate as needed. Leaves the
 * worktree ready to push on success; on an untrustworthy conflict it opens the PR
 * or aborts (as slice 04 defines) and reports a terminal reason. Pushing is the
 * caller's job so it can retry the whole merge if the target has moved.
 * @param {string} workdir
 * @param {{ source: string, sourceRef: string, target: string }} ctx
 * @param {Opts} opts
 * @returns {Promise<MergeOutcome>}
 */
async function mergeInto(workdir, { source, sourceRef, target }, opts) {
  await git(['checkout', '--quiet', target], { cwd: workdir });

  let mergeOutput;
  try {
    mergeOutput = await git(
      ['merge', '--no-edit', '-m', `Merge ${source} into ${target} [merge-cascade]`, sourceRef],
      { cwd: workdir },
    );
  } catch (mergeError) {
    const conflicted = (await git(['diff', '--name-only', '--diff-filter=U'], { cwd: workdir }))
      .split('\n')
      .filter(Boolean);
    if (conflicted.length === 0) {
      // A merge that died before starting (unrelated histories, dirty tree, …)
      // leaves no MERGE_HEAD to abort, and its own error is the one to report.
      await git(['merge', '--abort'], { cwd: workdir }).catch(() => {});
      const stderr = (/** @type {any} */ (mergeError).stderr ?? '').trim();
      const detail = stderr.split('\n').at(-1) || /** @type {Error} */ (mergeError).message;
      return { ready: false, upToDate: false, reason: `merge failed without conflicted files: ${detail}` };
    }

    // Lockfiles are regenerated from the resolved manifest, never text-merged, so
    // they are held out of the AI's conflict set.
    const lockSet = new Set(opts.lockfiles);
    const lockfiles = conflicted.filter((f) => lockSet.has(basename(f)));
    const aiFiles = conflicted.filter((f) => !lockSet.has(basename(f)));

    // Without a regenerate command a conflicted lockfile cannot be resolved safely;
    // fail report-only rather than risk a hand-merged lockfile.
    if (lockfiles.length > 0 && !opts.regenerate) {
      await git(['merge', '--abort'], { cwd: workdir });
      return {
        ready: false,
        upToDate: false,
        reason: `lockfile conflict with no --regenerate configured: ${lockfiles.join(', ')}`,
      };
    }

    /** @type {{ files: { path: string, confidence: string, reasoning: string }[] } | null} */
    let verdict = null;
    if (aiFiles.length > 0) {
      const result = await resolveConflicts(workdir, aiFiles, opts);
      if (!result.ok) {
        // No usable attempt (the agent could not run): report only, branch untouched.
        if (!result.attempt) {
          await git(['merge', '--abort'], { cwd: workdir });
          return { ready: false, upToDate: false, reason: result.reason };
        }
        // An attempt exists but is not trustworthy: hand it to the owning team as a PR.
        const pr = await openPr(workdir, {
          source,
          target,
          reason: result.reason,
          attempt: result.attempt,
          teams: opts.teams,
          dryRun: opts.dryRun,
        });
        return { ready: false, upToDate: false, reason: `${result.reason}${pr}` };
      }
      verdict = result.verdict;
    }

    // The distilled reasoning + suspect files behind an AI-touched merge, for a PR
    // body when a later gate rejects it.
    const failAttempt = (/** @type {string[]} */ fallbackFiles) => ({
      reasoning: verdict ? summarizeVerdict(verdict) : 'Automated merge could not be pushed.',
      suspectFiles: verdict ? verdict.files.map((f) => f.path) : fallbackFiles,
    });

    if (lockfiles.length > 0) {
      try {
        await execFileP('sh', ['-c', /** @type {string} */ (opts.regenerate)], { cwd: workdir });
      } catch {
        const pr = await openPr(workdir, {
          source,
          target,
          reason: 'lockfile regeneration failed',
          attempt: failAttempt(lockfiles),
          teams: opts.teams,
          dryRun: opts.dryRun,
        });
        return { ready: false, upToDate: false, reason: `lockfile regeneration failed${pr}` };
      }
      await git(['add', '--', ...lockfiles], { cwd: workdir });
    }

    if (opts.gate) {
      try {
        await execFileP('sh', ['-c', opts.gate], { cwd: workdir });
      } catch {
        const pr = await openPr(workdir, {
          source,
          target,
          reason: 'gate failed',
          attempt: failAttempt(lockfiles),
          teams: opts.teams,
          dryRun: opts.dryRun,
        });
        return { ready: false, upToDate: false, reason: `gate failed${pr}` };
      }
    }
    await git(['commit', '--no-edit'], { cwd: workdir });
    return { ready: true, upToDate: false, resolvedCount: conflicted.length };
  }

  if (mergeOutput.includes('Already up to date')) {
    return { ready: false, upToDate: true };
  }
  return { ready: true, upToDate: false, resolvedCount: 0 };
}

/**
 * Pushes the target to origin, never with force. A non-fast-forward rejection —
 * the target moved under us — returns false so the caller can redo the merge on
 * the new tip; any other push failure is a real error and propagates.
 * @param {string} workdir
 * @param {string} target
 * @param {boolean} dryRun when set, report success without touching origin
 * @returns {Promise<boolean>} true when the push landed
 */
async function tryPush(workdir, target, dryRun) {
  if (dryRun) return true;
  try {
    await git(['push', '--quiet', 'origin', target], { cwd: workdir });
    return true;
  } catch (error) {
    const stderr = /** @type {any} */ (error).stderr ?? '';
    if (/rejected|non-fast-forward|fetch first/i.test(stderr)) return false;
    throw error;
  }
}

/**
 * Runs the copilot CLI with stdin closed. Using spawn (not execFile) with an ignored
 * stdin is deliberate: execFile leaves the child's stdin an open pipe with no EOF, so
 * anything on the agent path that prompts for input (an auth nudge, a permission
 * confirmation) blocks until the timeout — a 20-minute hang. With stdin at /dev/null
 * such a read gets immediate EOF and the agent fails fast instead. stdout/stderr are
 * discarded; the orchestrator reads the verdict file, never the agent's output.
 * Rejects with { killed: true } on timeout, an ENOENT error when copilot is absent,
 * and a plain non-zero-exit error otherwise — the shape resolveConflicts classifies.
 * @param {string[]} args
 * @param {{ cwd: string, env: Record<string, string>, timeoutMs: number }} opts
 * @returns {Promise<void>}
 */
function runAgent(args, { cwd, env, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const child = spawn('copilot', args, { cwd, env, stdio: ['ignore', 'ignore', 'ignore'] });
    let killed = false;
    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (killed) {
        const error = /** @type {any} */ (new Error('resolution timed out'));
        error.killed = true;
        return reject(error);
      }
      if (code !== 0) return reject(new Error(`copilot exited with code ${code}`));
      resolve();
    });
  });
}

/** Only these reach the resolution agent; push credentials never do. */
function agentEnv() {
  const env = /** @type {Record<string, string>} */ ({});
  for (const [key, value] of Object.entries(process.env)) {
    if (['PATH', 'HOME', 'TMPDIR'].includes(key) || key.startsWith('COPILOT_')) {
      env[key] = /** @type {string} */ (value);
    }
  }
  return env;
}

/**
 * @typedef {{ reasoning: string, suspectFiles: string[] }} Attempt
 * @typedef {(
 *   | { ok: true, verdict: { confidence: string, files: { path: string, confidence: string, reasoning: string }[] } }
 *   | { ok: false, reason: string, attempt: Attempt | null }
 * )} ResolveResult
 */

/**
 * Has the copilot CLI resolve the conflicted files, then enforces the guardrails
 * the agent is never trusted with. On success the resolved files are staged and
 * the verdict file removed, ready to commit. On failure it reports whether an
 * (untrusted) attempt exists in the worktree: a guardrail rejection leaves one
 * for the PR route, whereas an agent that could not run at all leaves none.
 * @param {string} workdir
 * @param {string[]} conflictedFiles
 * @param {{ resolveTimeoutMs: number, lockfiles?: string[] }} opts
 * @returns {Promise<ResolveResult>}
 */
async function resolveConflicts(workdir, conflictedFiles, opts) {
  if (conflictedFiles.length === 0) {
    return { ok: false, reason: 'merge failed without conflicted files', attempt: null };
  }

  const prompt = `A git merge stopped on conflicts in this repository (the current working directory).
Resolve the conflicts in exactly these files, and no others:
${conflictedFiles.map((f) => `- ${f}`).join('\n')}
Preserve the intent of both sides. Do not run shell commands; only read and edit files.
Resolve the code as if it had been written that way from the start: do NOT add comments
about the merge, the conflict, or which side a change came from (no "main", "master", "the branch",
"ours", "theirs", "incoming", "kept both", etc.). Keep only comments that belong in the
final source on their own merit.
Then write a file named ${VERDICT_FILE} (JSON) shaped as:
{ "confidence": "HIGH" | "MEDIUM" | "LOW", "files": [{ "path": "...", "confidence": "...", "reasoning": "..." }] }
covering every file listed above. Report HIGH only if you are completely sure nothing was omitted.`;

  try {
    await runAgent(['-p', prompt, '--allow-tool', 'write', '--deny-tool', 'shell'], {
      cwd: workdir,
      env: agentEnv(),
      timeoutMs: opts.resolveTimeoutMs,
    });
  } catch (error) {
    const why = /** @type {any} */ (error).killed
      ? 'timed out'
      : /** @type {any} */ (error).code === 'ENOENT'
        ? 'copilot not found'
        : 'copilot exited with an error';
    return { ok: false, reason: `resolution failed: ${why}`, attempt: null };
  }

  const verdictPath = join(workdir, VERDICT_FILE);
  let verdict;
  try {
    verdict = JSON.parse(await readFile(verdictPath, 'utf8'));
  } catch {
    return {
      ok: false,
      reason: 'resolution rejected: verdict missing or unparseable',
      attempt: { reasoning: 'The agent produced no parseable verdict for its edits.', suspectFiles: conflictedFiles },
    };
  }

  // From here the agent left a real attempt on disk; a rejection hands it to a human.
  const attempt = { reasoning: summarizeVerdict(verdict), suspectFiles: conflictedFiles };
  /** @param {string} reason @returns {ResolveResult} */
  const reject = (reason) => ({ ok: false, reason, attempt });

  if (verdict.confidence !== 'HIGH') {
    return reject(`resolution rejected: confidence ${verdict.confidence ?? 'missing'}`);
  }
  const covered = new Set((verdict.files ?? []).map((/** @type {{path: string}} */ f) => f.path));
  const uncovered = conflictedFiles.filter((f) => !covered.has(f));
  if (uncovered.length > 0) {
    return reject(`resolution rejected: verdict does not cover ${uncovered.join(', ')}`);
  }
  for (const file of conflictedFiles) {
    const content = await readFile(join(workdir, file), 'utf8').catch(() => '');
    if (/^(<{7}|={7}$|>{7} )/m.test(content)) {
      return reject(`resolution rejected: conflict markers remain in ${file}`);
    }
  }
  // When a merge stops on conflicts, everything that merged cleanly is already
  // staged in the index — legitimate merge content, not an agent edit. The agent
  // has no shell, so it cannot stage anything: its whole footprint is worktree
  // edits against the index plus untracked files. Lockfiles held out of the AI's
  // set sit unmerged here and are regenerated after; they are expected too.
  const lockSet = new Set(opts.lockfiles ?? []);
  const worktreeEdits = (await git(['diff', '--name-only'], { cwd: workdir })).split('\n').filter(Boolean);
  const untracked = (await git(['status', '--porcelain', '--untracked-files=all'], { cwd: workdir }))
    .split('\n')
    .filter((line) => line.startsWith('?? '))
    .map((line) => line.slice(3));
  const unexpected = [...worktreeEdits, ...untracked].filter(
    (path) => path !== VERDICT_FILE && !conflictedFiles.includes(path) && !lockSet.has(basename(path)),
  );
  if (unexpected.length > 0) {
    return reject(`resolution rejected: changes outside conflicted files: ${unexpected.join(', ')}`);
  }

  await unlink(verdictPath);
  await git(['add', '--', ...conflictedFiles], { cwd: workdir });
  return { ok: true, verdict };
}

/**
 * Per-file reasoning distilled from a verdict, for the PR body.
 * @param {{ files?: { path: string, confidence: string, reasoning: string }[] }} verdict
 */
function summarizeVerdict(verdict) {
  const files = verdict?.files ?? [];
  if (files.length === 0) return '(no per-file reasoning provided)';
  return files.map((f) => `- ${f.path} (${f.confidence}): ${f.reasoning}`).join('\n');
}

/**
 * @typedef {{ map: Record<string, string | string[]> | null, warning: string | null }} TeamsConfig
 * @typedef {{ gate?: string, resolveTimeoutMs: number, teams: TeamsConfig, lockfiles: string[], regenerate?: string, dryRun: boolean }} Opts
 */

/**
 * Parses the injected `--teams` JSON: suffix key → reviewer (string or list),
 * plus a `_default` entry. A missing or malformed value is not fatal — routing
 * falls back to no reviewer with a warning surfaced on the PR's report line.
 * @param {string | undefined} raw
 * @returns {TeamsConfig}
 */
function parseTeams(raw) {
  if (raw === undefined) return { map: null, warning: 'no --teams mapping configured' };
  try {
    const map = JSON.parse(raw);
    if (!map || typeof map !== 'object' || Array.isArray(map)) throw new Error('not an object');
    return { map, warning: null };
  } catch {
    return { map: null, warning: 'team mapping is not valid JSON' };
  }
}

/**
 * Resolves who to request review from for a failure PR on `target`. Matches the
 * longest mapping key that is a trailing substring of the branch's team-suffix
 * (the part after the version); unmatched branches and develop fall to `_default`.
 * When nothing resolves — no mapping, or no match and no `_default` — the PR is
 * still opened with no reviewer and a warning for the report.
 * @param {string} target
 * @param {TeamsConfig} teams
 * @returns {{ reviewers: string[], label: string, warning: string | null }}
 */
function resolveReviewers(target, { map, warning }) {
  if (!map) return { reviewers: [], label: 'unrouted', warning };
  const suffix = /^\d+\.\d+\.\d+-(.+)$/.exec(target)?.[1] ?? null;
  const key = suffix
    ? Object.keys(map)
        .filter((k) => k !== '_default' && suffix.endsWith(k))
        .sort((a, b) => b.length - a.length)[0]
    : undefined;
  const asList = (/** @type {string | string[] | undefined} */ value) =>
    (Array.isArray(value) ? value : value ? [value] : []).filter(Boolean);
  if (key) return { reviewers: asList(map[key]), label: key, warning: null };
  if (map._default != null) return { reviewers: asList(map._default), label: '_default', warning: null };
  return { reviewers: [], label: 'unrouted', warning: 'no matching team and no _default in mapping' };
}

/** gh inherits the full environment: the push credential lives here, by design. */
async function gh(/** @type {string[]} */ args, /** @type {{ cwd: string }} */ { cwd }) {
  const { stdout } = await execFileP('gh', args, { cwd });
  return stdout;
}

/** Last stderr line of a failed gh invocation — the part worth putting on a report line. */
function ghErrorDetail(/** @type {unknown} */ error) {
  const err = /** @type {any} */ (error);
  if (err.code === 'ENOENT') return 'gh not found';
  const detail = String(err.stderr ?? '').trim().split('\n').filter(Boolean).at(-1);
  return `gh error${detail ? `: ${detail}` : ''}`;
}

/**
 * Captures the agent's in-progress merge attempt on the target's dedicated side
 * branch and opens (or updates) a PR into the target. The target branch itself
 * is never pushed. Returns a short suffix for the report line; a gh failure is
 * surfaced there rather than crashing the run.
 * @param {string} workdir
 * @param {{ source: string, target: string, reason: string, attempt: Attempt, teams: TeamsConfig, dryRun: boolean }} ctx
 * @returns {Promise<string>}
 */
async function openPr(workdir, { source, target, reason, attempt, teams, dryRun }) {
  const side = `auto-merge/${target}`;
  const { reviewers, label, warning } = resolveReviewers(target, teams);
  const route = `${label}${warning ? ` (⚠ ${warning})` : ''}`;
  // A dry run reports where the PR would go but pushes no side branch and calls no gh.
  if (dryRun) return `; would open PR → review: ${route}`;
  // The verdict must never land in a commit; the attempt's own edits do.
  await unlink(join(workdir, VERDICT_FILE)).catch(() => {});
  await git(['add', '-A'], { cwd: workdir });
  await git(['commit', '--no-edit', '-m', `AI merge attempt: ${source} into ${target} [merge-cascade]`], { cwd: workdir });
  await git(['push', '--force', 'origin', `HEAD:${side}`], { cwd: workdir });

  const body = [
    `Automated merge of \`${source}\` into \`${target}\` needs human review — automation was not confident enough to push it.`,
    '',
    `**Why:** ${reason}`,
    '',
    '**Suspect files**',
    ...attempt.suspectFiles.map((f) => `- ${f}`),
    '',
    '**Agent reasoning**',
    attempt.reasoning,
  ].join('\n');
  const bodyDir = await mkdtemp(join(tmpdir(), 'cascade-pr-'));
  const bodyFile = join(bodyDir, 'body.md');
  await writeFile(bodyFile, body);
  const title = `Merge ${source} into ${target} needs review`;
  // Requesting review is a separate, best-effort step: an unresolvable reviewer
  // (a bad --teams entry) must not report an opened PR as a failure.
  const requestReview = async (/** @type {string} */ prRef) => {
    if (reviewers.length === 0) return '';
    try {
      await gh(['pr', 'edit', prRef, ...reviewers.flatMap((r) => ['--add-reviewer', r])], { cwd: workdir });
      return '';
    } catch (error) {
      return ` (⚠ reviewer request failed: ${ghErrorDetail(error)})`;
    }
  };
  try {
    const existing = JSON.parse(
      (await gh(['pr', 'list', '--head', side, '--base', target, '--state', 'open', '--json', 'number'], {
        cwd: workdir,
      })) || '[]',
    );
    if (existing.length > 0) {
      await gh(['pr', 'edit', String(existing[0].number), '--title', title, '--body-file', bodyFile], {
        cwd: workdir,
      });
      const reviewWarning = await requestReview(String(existing[0].number));
      return `; PR updated: #${existing[0].number} → review: ${route}${reviewWarning}`;
    }
    const url = (
      await gh(['pr', 'create', '--head', side, '--base', target, '--title', title, '--body-file', bodyFile], {
        cwd: workdir,
      })
    ).trim();
    const reviewWarning = await requestReview(url);
    return `; PR opened: ${url} → review: ${route}${reviewWarning}`;
  } catch (error) {
    return `; PR creation failed: ${ghErrorDetail(error)} (attempt pushed to ${side})`;
  } finally {
    await rm(bodyDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
