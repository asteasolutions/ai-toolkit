# Release branch merge cascade

A weekly, AI-assisted job that keeps every future release branch (and `develop`)
continuously merged from its predecessor along a single version-ordered chain:

```
main branch → lowest unreleased release branch → … → highest → develop
```

The main branch is auto-detected: whichever of `main` or `master` exists on origin.
A repository with both (or neither) fails the run before anything is merged.

Clean merges are pushed immediately. Conflicted merges are resolved by Copilot CLI
behind deterministic guardrails and a build/test gate; anything below full confidence
becomes a pull request for the owning team and the chain stops there. The run exits
non-zero with a per-branch report whenever the chain did not complete.

## What to copy

The deliverable is two files — copy both into the target repository:

| File | Destination in the target repo |
| --- | --- |
| `cascade.mjs` | repository root on the default branch; the workflow runs `node cascade.mjs` from the checkout root |
| `merge-cascade.yml` | `.github/workflows/merge-cascade.yml` |

`cascade.mjs` is dependency-free (Node built-ins only) and is copied verbatim — all
configuration is injected by the workflow, never edited into the script.
If you place the script elsewhere, update the `node cascade.mjs` command in the
workflow to use that path relative to the checkout root.

## Configuration

Only the **tokens** come from GitHub, as repository **Secrets**. Everything else is
**hardcoded directly in `merge-cascade.yml`** — edit the flag values in the `Run merge
cascade` step to match your repo.

### Secrets (the only GitHub-configured values)

| Secret | Purpose |
| --- | --- |
| `MERGE_CASCADE_APP_ID` / `MERGE_CASCADE_APP_KEY` | A GitHub App installed on the repo, with contents + pull-requests write and branch-protection bypass. Its token performs all pushes and PR creation, and **triggers the branches' CI** (the default `GITHUB_TOKEN` would not). A fine-grained PAT or bot token can be substituted — set it directly as `GH_TOKEN` and drop the `create-github-app-token` step. |

Copilot needs **no secret**: the workflow authenticates the Copilot CLI with the
built-in `GITHUB_TOKEN` via the `copilot-requests: write` permission, billed to the
organization. This requires the org Copilot policy **"Allow use of Copilot CLI billed
to the organization"** (enabled by default where the Copilot CLI policy is active).
If that policy is off, fall back to a user-owned fine-grained PAT with the **Copilot
Requests** account permission: store it as a secret and point the workflow's
`COPILOT_GITHUB_TOKEN` env entry at it instead of `secrets.GITHUB_TOKEN`.

Official GitHub setup instructions:

- [Using Copilot CLI in GitHub Actions with GITHUB_TOKEN](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli-in-actions)
  covers the organization policy and required workflow permission.
- [Authenticating Copilot CLI in Actions with a PAT](https://docs.github.com/en/copilot/how-tos/copilot-cli/automate-copilot-cli/automate-with-actions#authenticate)
  covers creating a fine-grained PAT with **Copilot Requests** permission and storing
  it as a repository secret for the fallback above.

### Flags to edit in the workflow

In the `Run merge cascade` step's `args=( … )` block, set these to match your repo
(delete any line you don't need):

| Flag | Meaning | If omitted |
| --- | --- | --- |
| `--gate` | Shell command run after an AI resolution; must pass (build + tests) before the merge is pushed. | ungated |
| `--resolve-timeout` | Per-resolution timeout, seconds. | `1200` |
| `--teams` | JSON mapping branch team-suffix → reviewer(s), with a `_default`. See below. | PRs open unrouted, with a warning |
| `--lockfiles` | Comma-separated lockfile basenames never text-merged (e.g. `package-lock.json,yarn.lock,pnpm-lock.yaml`). | lockfiles treated as normal files |
| `--regenerate` | Shell command that regenerates the lockfile(s) from the resolved manifest. Required if `--lockfiles` is set and one conflicts. | a conflicting lockfile fails the branch |

`--teams` JSON (the longest team-suffix that is a trailing match of the branch name
wins; unmatched branches and `develop` fall to `_default`):

```json
{
  "team-alpha": "myorg/alpha-reviewers",
  "team-beta": ["myorg/beta-lead", "some-user"],
  "_default": "myorg/release-managers"
}
```

## Security: credential isolation

The App token and the Copilot credential are both present in the run step's environment,
but `cascade.mjs` forwards only `PATH`, `HOME`, `TMPDIR`, and `COPILOT_*` variables to
the copilot subprocess. The App token (`GH_TOKEN`) is therefore **stripped** from the
agent's environment automatically — a prompt-injected agent cannot push or exfiltrate
it; its blast radius is bad file edits, which the guardrails and gate stand behind.

Because of this filter, the Copilot credential must be `COPILOT_*`-prefixed to reach the
agent. The Copilot CLI reads **`COPILOT_GITHUB_TOKEN`** (it also accepts `GH_TOKEN` /
`GITHUB_TOKEN`, but those are stripped here as push credentials), so the template feeds
the built-in `GITHUB_TOKEN` to the CLI under that name — it authenticates the CLI *and*
survives the filter. Handing it to the agent is safe: the workflow grants it only
`contents: read` and `copilot-requests: write`, so it cannot push anything.
Alternatively, authenticate via a config file under `HOME` (e.g. `copilot` → `/login`),
which the agent inherits since `HOME` is forwarded.

## Running it

- **Scheduled:** every Monday 06:00 UTC (edit the `cron` in `merge-cascade.yml`).
- **On demand:** GitHub → **Actions** → *Release branch merge cascade* → **Run workflow**,
  or `gh workflow run merge-cascade.yml`.
- **Dry run:** run the workflow via **Run workflow** with **dry_run** checked (or
  `gh workflow run merge-cascade.yml -f dry_run=true`, or `cascade.mjs … --dry-run`
  directly). A dry run rehearses the whole cascade locally — including Copilot
  resolution, guardrails, and the gate — but makes **no outward changes**: nothing is
  pushed, no side branch is created, and no PR is opened. The report reads `would merge`
  / `would open PR → review: <team>` so you can see the exact outcome each branch would
  get. (It still spends Copilot tokens and runs the gate command.)

The per-branch report (✅ merged / ❌ failed / ⏭ skipped) is printed to the log and
rendered to the run's **step summary**. A non-zero exit marks the run failed whenever
the chain did not complete.

## Prerequisites to verify in the target repo

- **Exactly one of `main` / `master` exists** — the chain head is auto-detected, and
  a repo with both or neither fails the run.
- **Releases are tagged on the main branch** — discovery excludes any release branch
  whose version is ≤ the latest release tag reachable from it.
- **Package manager** for lockfile regeneration is installed in the job (add the setup
  step noted in the workflow) and its regenerate command is set in `--regenerate`.
- **Branch protection** on release branches allows the App to push (bypass), or the
  merges cannot land.
- **Gate commands** (build + tests) run on GitHub-hosted runners and are set in `--gate`.
- **Copilot org policy** — "Allow use of Copilot CLI billed to the organization" is
  enabled (default where the Copilot CLI policy is active); usage bills to the org's
  AI credits. With the PAT fallback instead, the token's owner needs a Copilot seat.
