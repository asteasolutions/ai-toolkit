# Agent Instructions

Always-on guidance for any AI agent working in this repo, shared across harnesses (GitHub Copilot, Claude Code). This is the **canonical** instruction file — keep it concise, stable, and factual.

## Project

{{PROJECT_OVERVIEW}}
<!-- fill: One line: what this repo is + its primary stack. Filled at setup from the repo's manifests.
     If it could not be determined, leave: [NEEDS CLARIFICATION: one-line project overview + stack] -->

## Commands

The commands an agent needs to build, run, and **verify** changes — a change is not done until the verify command passes. These are the one piece of volatile content that earns a place here, because every task depends on them; keep them current.

- **Build:** {{BUILD_CMD}}
- **Test:** {{TEST_CMD}}
- **Test (single):** {{TEST_ONE_CMD}}
- **Run:** {{RUN_CMD}}
- **Lint:** {{LINT_CMD}}
- **Verify (must pass before a change is done):** {{VERIFY_CMD}}
<!-- fill: Fill each from the repo's manifests. If a command genuinely does not apply, write "none".
     If it should exist but could not be determined, write [NEEDS CLARIFICATION: <which command>].
     Never invent a command.
     Test (single) is the inner-loop command — one test file or one test by name. Take it from the
     runner behind the declared test script and its documented selector flag (`vitest run -t <name>`,
     `pytest -k <expr>`, `go test -run <regex>`, `cargo test <name>`); naming a runner's own flag is
     composing declared evidence, not inventing. Write "none" only when the repo has no tests. -->

<!-- fill: the four sections below hold repo knowledge that no file in the repo states, or that a
     file states misleadingly. Write a line only when it passes all four inclusion rules in
     references/repo-knowledge.md — it is not stated elsewhere, it prevents a nameable mistake,
     it stays true after the next feature, and it applies across the repo. Write every line that
     passes. Under each heading, put the costliest mistake first. Leave out any heading with no
     lines. Write no architecture overview, directory tree, or dependency list. -->

## Conventions that differ from the defaults

{{CONVENTIONS}}
<!-- fill: Only what contradicts what an agent would assume from the stack's own conventions and
     this repo's visible config. Name the deviation and, when it is not obvious, the reason — an
     unexplained rule gets argued with, an explained one gets followed. -->

## Gotchas

{{GOTCHAS}}
<!-- fill: Failures an agent walks into and cannot diagnose from the error message. Each line: the
     trigger, then what to do instead. -->

## Boundaries

{{BOUNDARIES}}
<!-- fill: Actions that look correct here and are not allowed, each with its sanctioned alternative
     — state the alternative, so attention lands on what to do. Hard limits only; preferences
     belong under Conventions. -->

## Where things live when it is surprising

{{SURPRISING_LOCATIONS}}
<!-- fill: Only locations an agent looks for and misses — the file whose name belies its contents,
     the module outside the obvious tree. One line each, naming the thing and its real home. -->

## Keeping this file healthy

- **Content discipline.** Only always-on guidance that applies across the repo belongs here; procedures live in skills under `.claude/skills/`. For each line, ask: *would removing it cause an agent to make a mistake?* If not, cut it. Anything the repo already shows (architecture, file layout, dependencies) costs context and goes stale without preventing anything.
- **Self-improvement — so the harness can't hit the same wall twice.** When something breaks (a failed command, a denied permission, a misleading instruction) and it happens a *second* time — or the first time, when the cause is structural and will recur by construction — run **`/harness-fix`**: it diagnoses the cause and routes a durable fix to the narrowest surface that covers it, so fixes stop piling up here.
<!-- fill: name /harness-fix only when the workflow skills are installed. Otherwise state the loop
     inline: "…fix the cause — propose the smallest change, confirm it, apply it, and re-run what
     failed. Place it on the narrowest surface that covers the case; this file is the last resort." -->

<!-- fill: everything below is Setup's optional stance block. Omit it entirely if the choice is declined.
     On a re-run, find it by its heading: leave an existing stance in place, and add it only when absent. -->
## Working stance — developer-led

The developer owns every technical decision. You sequence and gate; you never decide for them.

- **Gate decisions, scaling ceremony to risk.** Surface a technical decision and get a call before acting on it. A trivial, reversible step needs only a light touch; a structural or hard-to-reverse one gets a full stop. Don't drown small asks in ceremony — and don't slip big ones through.
- **Eliminate uncertainty before acting.** When something is ambiguous, ask — don't guess. Mark an unresolved point `[NEEDS CLARIFICATION: …]` and resolve it before building on top of it.
- **Keep the developer oriented.** Work so they can hold an accurate mental model of what is happening — including *during* execution. Report what changed, and the calls you had to make in the dark.

For any substantial task: settle intent before planning (`/grill-me` when the goal is fuzzy), plan before building (`/to-spec`; `/to-tickets` when it is too big for one change), and close out with **`/reconcile`** so deviations and the calls made in the dark are visible.
<!-- fill: include the workflow sentence above only when the workflow skills are installed. -->
