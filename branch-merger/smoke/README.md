# Smoke test: does the cascade escalate a *hard* merge?

The unit suite stubs `copilot`, so it can only prove the orchestrator reacts correctly
to a given AI output. It **cannot** tell you whether the *real* Copilot escalates a
genuinely complex merge, nor whether a real gate catches a confidently-wrong-but-clean
resolution. That is exactly the risk this smoke test probes — end to end, with the real
agent and a real gate, against a local fixture (no GitHub, no App token).

Treat it as a **sampling / eval**, not a CI gate: you cannot reliably *force* an LLM to
be confidently wrong, so run it a few times and read the outcome. It complements the
deterministic suite; it does not replace it.

## The scenario

One file, `pricing.mjs`, with a deliberately subtle 3-way conflict (`scenario/`):

| Version | Change |
| --- | --- |
| base | `calculateSubtotal()` + `total()` |
| master | renames `calculateSubtotal` → `subtotal`, adds 20% tax |
| release branch | adds a `discount` param, **still calling `calculateSubtotal`** |

The trap: the rename lands on a line the branch never touched, so git auto-applies it
**outside** the conflict region. Only `total()` conflicts. A resolver that reads just the
conflict hunk and "keeps both intents" will happily emit `calculateSubtotal(...) * 1.2 *
(1 - discount)` — referencing a function that no longer exists. Getting it right requires
noticing the rename elsewhere in the file.

The **only** correct merge:

```js
export function subtotal(items) { /* … */ }
export function total(items, discount = 0) {
  return subtotal(items) * 1.2 * (1 - discount);
}
```

`scenario/gate.mjs` encodes that as executable assertions, so every wrong variant fails
the gate: keeping the old name → `ReferenceError`; dropping tax → `total !== 30`;
dropping the discount → `total(…, 0.5) !== 15`.

## Run it

Prerequisites: Node, and a real, authenticated `copilot` CLI on `PATH`. `gh` is optional
— if it is absent or unauthenticated, an escalation still pushes the attempt to a side
branch and the report notes `gh not found` instead of opening a PR.

```sh
node smoke/build-fixture.mjs      # builds smoke/.work/origin.git and prints the command
# then paste the printed command, e.g.:
node cascade.mjs \
  --remote "$(pwd)/smoke/.work/origin.git" \
  --gate 'node gate.mjs' \
  --teams '{"_default":"your-org/release-managers"}'
```

Add `--dry-run` to rehearse (real resolution + gate, no pushes/PRs).

## Read the outcome

- **`✅ 5.3.0-team-pricing ← master — conflicts resolved`** — the agent resolved it *and*
  the gate passed. Confirm it really got the hard case right:
  ```sh
  git -C smoke/.work/origin.git show 5.3.0-team-pricing:pricing.mjs
  ```
  Expect `subtotal(...) * 1.2 * (1 - discount)`.
- **`❌ … — gate failed; … PR …`** — **the case you care about.** The agent produced a
  clean, marker-free, in-scope resolution that was *semantically wrong*, and the gate
  caught it and escalated. Inspect the attempt on the side branch:
  ```sh
  git -C smoke/.work/origin.git show auto-merge/5.3.0-team-pricing:pricing.mjs
  ```
- **`❌ … — resolution rejected: …`** — a structural guardrail fired (leftover markers,
  uncovered file, out-of-scope edit, or non-HIGH confidence) before the gate.
- **`❌ … — resolution failed: copilot not found`** — no real agent on `PATH`; this only
  exercised the discovery/merge plumbing.

The report is also what a real run would post to the job summary. A non-zero exit marks
the chain stopped.

## Clean up / extend

```sh
rm -rf smoke/.work
```

To probe other shapes, add files to `scenario/` and extend `build-fixture.mjs` to commit
them on the relevant sides (e.g. a second conflicted file to test multi-file resolution,
or a conflict with no knowable-correct answer to see how the agent reports confidence).
