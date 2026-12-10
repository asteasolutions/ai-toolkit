# Repo knowledge reference — what the repo does not state

What to gather during Explore beyond stack and commands: the repo-specific knowledge that prevents mistakes and that no file in the repo states, or states only misleadingly. You find it the same way any agent would — by looking — and write down only what the looking does not turn up. Same anti-invention contract as [`discovery.md`](discovery.md) — every line traces to evidence or it is not written.

**The governing idea.** An agent arrives with the repo checked out, a terminal, and grep. It already has the environment. `AGENTS.md` is a **cache** of what the environment does not say. A line earns its slot only when the lookup fails or the lookup misleads.

This is why the architecture overview does not belong here, however natural it feels to write one. Measured across repositories, repository overviews carry no accuracy benefit and cost over 20% more per task, because they duplicate what the agent reads anyway — and reads more accurately from the source.

## The inclusion test

A candidate line is written only when it passes **all four**:

1. **Non-inferable.** An agent with the repo, a terminal, and grep cannot get this by looking. A restatement of a manifest, a config, a lockfile, a directory tree, a README section, **or a line already in this `AGENTS.md`** fails here — the environment already says it. Judge that last clause against the file *after* the currency pass in [`content-plan.md`](content-plan.md): a line already marked wrong or spent is not something the agent can rely on finding, so it does not suppress the candidate that replaces it.
2. **Load-bearing.** Finish the sentence *"without this line the agent will…"* with a concrete mistake. No nameable mistake, no line.
3. **Durable.** Still true after the next feature ships.
4. **Broad.** Bears on work anywhere in the repo, or on the parts an agent touches most.

Rules 1 and 2 carry the weight, and both settle by **action** rather than taste: rule 1 is "go try to find it by looking, in this repo, now"; rule 2 is "name the mistake". Run them in that order — rule 1 is a lookup and disqualifies most candidates before judgment enters.

Fail 3 or 4 but pass 1 and 2 → route to a scoped file (below). Fail 1 or 2 → cut.

**Trim before you cut.** A candidate is usually a bundle of facts with different verdicts: half restates what a hook already prints, half is the nuance nothing states. When part of a line fails rule 1, strip that part and re-test what remains rather than discarding the whole candidate. Most surviving lines are the trimmed remainder of one that failed as first written.

**The rules set the length; no line count does.** Write every candidate that passes all four and cut every one that does not — a repo with fifteen genuine traps gets fifteen lines, and a repo with none gets no sections at all. Zero is a legitimate result; so is a long list, when each line names a distinct mistake.

**Rank what survives.** Order the lines within each heading by the cost of the mistake they prevent, worst first. The agent loads the whole file either way — this ordering is for the humans who review and prune it, who do read top-down and do stop early.

**A long list is a signal worth acting on.** When many lines pass, look before writing them all down:

- **Re-run rule 1 as an action, not a judgment.** Go and try the lookup. Most candidates that *feel* non-inferable die here — this is where the count usually collapses.
- **Check rule 4 honestly.** Knowledge about one directory or one language belongs to that scope, not to every future turn. Route it (see below) rather than widening it.
- **Prefer the structural fix.** A trap that can be made impossible — a rename, a `DO NOT EDIT` header, a lint rule, a script that encodes the step — should be fixed rather than documented. Each fix retires a line instead of storing it. Offer these to the developer alongside the lines.

What remains after those three is the real set. Write it.

### Worked examples

| Candidate | Verdict |
|---|---|
| "The service layer in `src/services/` orchestrates repositories in `src/repositories/`, which wrap Prisma." | **Cut.** Fails 1 — `ls src/` and one file read say it, and say it more accurately. Fails 2 — name the mistake; there is none. |
| "Repositories never take a transaction argument — it rides on AsyncLocalStorage, set by request middleware. Passing one opens a second connection." | **Keep.** No config states it, the signature actively misleads, the mistake is expensive, and every data-touching change meets it. |
| "This project uses TypeScript with strict mode enabled." | **Cut.** Fails 1 — `tsconfig.json` says so. |
| "`npm test` passes locally but CI also runs `test:contract`, which needs Docker up." | **Keep.** The CI-vs-scripts delta; no local signal confesses it. |
| "Run `npm run lint` before committing." | **Cut** when a pre-commit hook already enforces it (fails 1 and 2 — the hook makes the mistake impossible). **Keep** when nothing enforces it and CI rejects the PR. |
| "Files under `.github/agents/` are generated — edit `.claude/agents/` instead." | **Keep.** The generated-artifact pair; editing the wrong copy is silently undone. |

## Evidence signals

Work this order — cheapest and highest-yield first.

1. **CI config vs. declared scripts.** The richest seam in any repo. Steps CI runs that no local script runs, required services, environment variables, `continue-on-error`, matrix exclusions. When CI does something a developer cannot reproduce with one declared command, that gap is a gotcha.
2. **Config that contradicts its tool's default.** Non-default compiler, linter, formatter, or test-runner settings; path aliases; custom resolvers. The deviation is evidence of a convention. Write it as a convention only when the config makes the intent unambiguous — otherwise the reason is a guess.
3. **Repo-authored guidance already present.** `CONTRIBUTING.md`, decision records, PR templates, existing instruction files. Rationale concentrates here. **Read-only in this pass**: whatever these already say is excluded by rule 1, never copied forward.
4. **Hooks and guards.** Pre-commit config, `CODEOWNERS`, protected paths, `do not edit` headers. These encode boundaries the repo already enforces; an agent that trips one burns a cycle. Note that an enforced rule often fails rule 2 — the enforcement already prevents the mistake. Keep it only when tripping it is expensive or the message is cryptic.
5. **Generated-artifact pairs.** Any file whose source lives elsewhere. Editing the generated copy is the classic non-inferable mistake, because the edit looks successful and disappears on the next sync.

**Absent knowledge yields nothing.** Unlike a command, this knowledge carries no obligation to exist — a repo with no surprises gets no sections. Never write `[NEEDS CLARIFICATION]` here, and never fill a heading to avoid leaving it empty.

## Where this does not go

Write none of the following, however conventional they look in other tools' output:

- Architecture or component overviews, layering descriptions, request-flow narrations.
- Directory trees and file-by-file maps.
- Dependency inventories and version lists.
- Restatements of the stack already named in `## Project`.
- Procedures and multi-step workflows — those are skills, loaded on demand.

Each is something the agent finds by looking, and each goes stale the moment the code moves.

## Routing what does not fit

Knowledge that passes rules 1 and 2 but fails 3 (durable) or 4 (broad) still has value — it just belongs elsewhere:

| Shape | Home |
|---|---|
| Durable, scoped to one path or language | A path-scoped rule file, when the repo already keeps one; otherwise offer it and let the developer decide |
| Durable, scoped to one domain or context | The repo's existing context or domain doc, when one exists |
| A procedure | A skill |
| Volatile, any breadth | Leave it out; it will be wrong within a release |

**Discover the repo's shape; never seed one.** A repo with no rules directory and no context docs gets none created for it — the same standing rule `discovery.md` applies to domain docs. When a scoped file is warranted and the developer approves it, `AGENTS.md` carries one pointer line naming both the material and the condition for reaching it, as a relative Markdown link under the knowledge heading the material would otherwise have gone under. A scoped file nothing points at is never read.

## Merging into an existing AGENTS.md

Nothing here is tool-owned — no markers, no managed region. On every run:

- **Already stated anywhere in the file** → drop the candidate as a duplicate. This is rule 1 doing its job: a line already in the file is something the agent finds by looking. Match on **meaning**, not on wording. Duplicate-dropping assumes the existing line is *true*; the currency test in [`content-plan.md`](content-plan.md) is what earns that assumption, which is why it runs first. A candidate suppressed by a line the developer declined to correct is named in the run summary rather than dropped silently.
- **Otherwise** → merge the line under the existing heading that covers it. Add one of the four headings only when no existing heading fits.
- **Placement** for new headings: after `## Commands`; before `## Keeping this file healthy` and the stance section when present; otherwise at the end.
- **Existing lines are never rewritten, reordered, or reworded.** This pass only adds.

Duplicate-dropping is also what makes re-runs safe: a second run over an unchanged repo re-derives the same candidates, finds each already present, and proposes nothing.
