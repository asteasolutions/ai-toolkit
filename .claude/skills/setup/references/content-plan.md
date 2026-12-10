# Content plan — one table for what stays, what goes, what arrives

[`repo-knowledge.md`](repo-knowledge.md) decides what earns a slot in `AGENTS.md`. This reference applies that same test in **both directions** — to the lines already in the file and to the candidates the run wants to add — and presents the result as **one table, once**.

A **line** here means one claim: usually one bullet or one sentence. A paragraph or bullet that makes several claims is split, and each claim gets its own verdict — the same trimming `repo-knowledge.md` applies to candidates.

"Inclusion rule N" always means the numbered rule in `repo-knowledge.md`'s inclusion test.

One table is the point. Currency and knowledge are the same question ("does this line earn its slot, given the repo as it stands?") asked of two populations, and splitting them into two previews doubles the developer's review for no extra information. Build the whole plan, then present it.

The governing idea carries over from `repo-knowledge.md`. `AGENTS.md` is a **cache** of what the environment does not say, and a cache that is never invalidated becomes **sediment** — layers that settled because adding felt safe and removing felt risky. Inclusion rule 1 (non-inferable) tests whether a line is *in the file*; it never tests whether the file is *right*. This plan is that test.

A stale line costs more than a missing one. A missing line leaves the agent to look, which it is good at. A stale line is a lookup that **misleads**: the agent trusts the cache, skips the lookup, and acts on something that stopped being true two releases ago.

## Build order

The order matters because the two populations interact. Run it before presenting anything:

1. **Test every existing line** for currency (below). Mark each **current**, **wrong**, **spent**, or **uncertain**.
2. **Gather new candidates** per `repo-knowledge.md` and apply its inclusion test.
3. **Check candidates for duplication against the file as step 1 leaves it** — a line marked *wrong* or *spent* no longer suppresses the candidate that would replace it. Without this order, an obsolete line about the old test command matches the candidate carrying the current one on meaning, and the accurate line is dropped as a duplicate of the inaccurate one. The more obsolete the file, the more the knowledge pass is silenced, and silently.
4. **Assemble the table** and present it once.

Read the whole of `AGENTS.md` in step 1, not only the headings `/setup` knows how to write. Content a previous `/setup` never touched goes stale exactly like content it did.

## The currency test

For each existing line, in this order:

1. **Resolve every concrete referent.** A path, a file, a command, a script name, a directory, a tool, a service, an environment variable — go and check that it exists. This is a lookup, not a judgement, and it settles most of the pass. A line naming something the repo no longer contains is **wrong**, and the evidence is the failed lookup.
2. **Check the claim against the evidence.** For a line that resolves, does what it asserts still match what the repo does? A declared script that changed, a CI step that moved, a convention the config now contradicts. Evidence comes from the signals `repo-knowledge.md` already works: CI config versus declared scripts, config that deviates from its tool's default, hooks and guards, generated-artifact pairs.
3. **Re-run inclusion rule 2 (load-bearing) — name the mistake.** A line that resolves and is accurate can still have gone dead: the trap it warned about was fixed, the boundary it named is now enforced by a hook, the gotcha was structural and someone fixed the structure. Finish *"without this line the agent will…"* against the repo as it stands **now**. No nameable mistake, no line.
4. **Apply the no-op test.** Does the line change behaviour versus what the agent does by default? *Write correct code*, *follow best practices*, *handle errors properly* — a line the model already obeys pays load to say nothing. This is **spent** too: it did not go dead, it was never live. A style or tone line that does change the output (*keep responses short*, *no emoji in commit messages*) is not a no-op; judge it like any other line.

Steps 1 and 2 find lines that are **wrong**. Steps 3 and 4 find lines that are merely **spent** — true, but not load-bearing. Keep the verdicts distinct: they warrant different rows and a developer reads them differently.

**A no-op is a verdict, not a question.** The no-op test settles by **running the document, not by debate** — so a line that fails it is evidence-dated exactly like a failed lookup, and it belongs in a **remove** row with its recommendation set. Routing it to *ask* because it is someone's prose hands back a decision the evidence already made, which is the burden this one-table design exists to avoid. Two people disagreeing about a no-op disagree about the model's default; settle that by running it, not by asking the developer to adjudicate.

**Uncertain is a real verdict, not a failure to reach one.** Much of a brownfield `AGENTS.md` encodes intent, history, or team agreements that no lookup can confirm or refute — a tracker choice, a review convention, a deliberate constraint. Those lines are not stale; they are outside what evidence can reach. Never delete a line on a hunch — that is exactly the rewrite this pass does not do.

**Uncertain means the evidence could not reach it, never that reaching it was uncomfortable.** A line that failed a test — a lookup, inclusion rule 2, or the no-op test — has a verdict; filing it as *ask* to avoid proposing a removal inflates the table with questions the plan already answered, and every such row spends the developer's attention twice. Reserve *ask* for what no test applies to.

## The table

One table, every row a decision, each carrying the evidence behind it. Default each row to its recommendation so the developer's cheapest action is a single yes.

| Row type | Population | Recommendation | Carries |
|---|---|---|---|
| **Add** | New candidate, passed the inclusion test | Add | The evidence that justifies it |
| **Correct** | Existing, verdict *wrong* | Correct to the accurate line | The line, and the failed lookup that dated it |
| **Remove** | Existing, verdict *spent* | Remove | What retired it — the hook, the rename, the fix; or, for a no-op, the default it restates |
| **Ask** | Existing, verdict *uncertain* | Keep | The question, so the developer can settle what evidence cannot |
| **Route** | Passes inclusion rules 1–2, fails 3 or 4 | Route to a scoped file | The proposed home, per `repo-knowledge.md` |

Lines with verdict **current** never appear. They are the large majority, and listing them turns the table into noise that hides the rows that need a decision.

**Prefer correcting to removing.** A wrong line existed because something needed saying; the referent moved, not the need.

The developer strikes or edits any row. `/setup` never rewrites a line on its own judgement — an approved row is the developer's decision, not the skill's.

## When a row is declined

A declined **correct** or **remove** row leaves the line in place, and it keeps suppressing whatever **add** row it matched. That is the developer's call, but say so in the run summary: name the candidate that stays dropped and the line that suppresses it, so the outcome is visible rather than silent.

## Size as a signal

The install verifier caps `AGENTS.md` at 12 KiB, well under Codex's 32 KiB silent truncation. A brownfield file already over the cap is the clearest evidence this plan is needed: recommend it before the writes, rather than letting the cap fail the run afterwards with no route to the cause.

Being over the cap is not itself a licence to cut. It changes what to recommend, never what a line's verdict is — every removal still needs its own evidence and its own row. When the approved rows leave the file still over, report the overage plainly and leave the rest alone: this pass retires what the evidence dates, and a file that is merely long is a decision for the developer.
