# Skill catalog

Each entry links to its instructions and identifies its origin and license. **Astea-authored** means an original Astea skill; **adapted** means an external skill modified by Astea; **imported** means externally authored material retained in the toolkit. Origins follow the recorded provenance and per-resource licenses, not a comparison with the latest upstream version.

Skills are grouped by their primary function, including workflows installed by another skill. Installation details appear in their entries and the bundled workflow notes below.

## Orchestration

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [agentic-loop](.claude/skills/setup-agentic-loop/templates/agentic-loop/SKILL.md) <!-- toolkit-resource: .claude/skills/setup-agentic-loop/templates/agentic-loop --> | Orchestrate implementation, verification, and independent review after approving a spec and its slices once. Installed by [setup-agentic-loop](.claude/skills/setup-agentic-loop/SKILL.md). | Astea-authored. | [MIT](.claude/skills/setup-agentic-loop/LICENSE) |

## Intent gathering and planning

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [grill-me](.claude/skills/grill-me/SKILL.md) <!-- toolkit-resource: .claude/skills/grill-me --> | Stress-test a plan, decision, or idea through a focused interview before committing to it. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/grill-me/LICENSE) |
| [to-spec](.claude/skills/to-spec/SKILL.md) <!-- toolkit-resource: .claude/skills/to-spec --> | Write the plan for a task as a thin spec: intent, test seams, decisions, and behaviour-level done criteria. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/to-spec/LICENSE) |
| [to-tickets](.claude/skills/to-tickets/SKILL.md) <!-- toolkit-resource: .claude/skills/to-tickets --> | Split a larger goal into vertical slices and local work-tree documents; publish to GitHub when requested. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/to-tickets/LICENSE) |
| [spec-review](.claude/skills/spec-review/SKILL.md) <!-- toolkit-resource: .claude/skills/spec-review --> | Review a requirement, user story, or spec for ambiguity, gaps, testability, and missing non-functional requirements; return the findings as questions for the author. | Astea-authored. | [MIT](.claude/skills/spec-review/LICENSE) |

## Research and project context

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [grounded](.claude/skills/grounded/SKILL.md) <!-- toolkit-resource: .claude/skills/grounded --> | Keep factual claims tied to evidence; use for citations, file claims, command results, or rechecking an answer. | Astea-authored. | [MIT](.claude/skills/grounded/LICENSE) |
| [grounded-research](.claude/skills/grounded-research/SKILL.md) <!-- toolkit-resource: .claude/skills/grounded-research --> | Investigate source-backed questions with claim-to-source traceability, counterevidence, and explicit confidence. | Astea-authored. | [MIT](.claude/skills/grounded-research/LICENSE) |
| [project-context](.claude/skills/project-context/SKILL.md) <!-- toolkit-resource: .claude/skills/project-context --> | Answer domain, issue, and project-context questions from a named project's local docs. | Astea-authored. | [MIT](.claude/skills/project-context/LICENSE) |

## Architecture and design

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [codebase-design](.claude/skills/codebase-design/SKILL.md) <!-- toolkit-resource: .claude/skills/codebase-design --> | Design smaller interfaces that hide more complexity; use when deciding module seams or improving testability. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/codebase-design/LICENSE) |
| [improve-codebase-architecture](.claude/skills/improve-codebase-architecture/SKILL.md) <!-- toolkit-resource: .claude/skills/improve-codebase-architecture --> | Find opportunities to deepen modules, inspect an HTML report, and explore a chosen improvement. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/improve-codebase-architecture/LICENSE) |

## Implementation and debugging

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [tdd](.claude/skills/tdd/SKILL.md) <!-- toolkit-resource: .claude/skills/tdd --> | Implement approved behavior one failing test at a time through the red/green/refactor loop. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/tdd/LICENSE) |
| [diagnosing-bugs](.claude/skills/diagnosing-bugs/SKILL.md) <!-- toolkit-resource: .claude/skills/diagnosing-bugs --> | Investigate a hard bug or performance regression through a structured diagnosis loop. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/diagnosing-bugs/LICENSE) |

## Review and reconciliation

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [code-review](.claude/skills/code-review/SKILL.md) <!-- toolkit-resource: .claude/skills/code-review --> | Review a PR or changed code in Copilot using the strict correctness and maintainability rubrics. | Primarily Astea-authored, incorporating material attributed to Cursor. | [MIT](.claude/skills/code-review/LICENSE) |
| [thermo-nuclear-review](.claude/skills/thermo-nuclear-review/SKILL.md) <!-- toolkit-resource: .claude/skills/thermo-nuclear-review --> | Deeply audit branch changes for correctness, security, breaking behavior, and regressions. | Imported from [Cursor’s team kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit). | [MIT](.claude/skills/thermo-nuclear-review/LICENSE) |
| [thermo-nuclear-code-quality-review](.claude/skills/thermo-nuclear-code-quality-review/SKILL.md) <!-- toolkit-resource: .claude/skills/thermo-nuclear-code-quality-review --> | Audit maintainability, abstraction quality, oversized files, and tangled conditionals with a strict rubric. | Imported from [Cursor’s team kit](https://github.com/cursor/plugins/tree/main/cursor-team-kit). | [MIT](.claude/skills/thermo-nuclear-code-quality-review/LICENSE) |
| [reconcile](.claude/skills/reconcile/SKILL.md) <!-- toolkit-resource: .claude/skills/reconcile --> | Compare the intended change with what was built; close out work with deviations and remaining decisions visible. | Astea-authored. | [MIT](.claude/skills/reconcile/LICENSE) |

### Which reviewer?

The two thermo-nuclear reviewers answer different questions, and neither covers the other.

| Question | Use | Reach for it when the change… | What you get |
| --- | --- | --- | --- |
| **Will this break, leak, or open a hole?** | `thermo-nuclear-review` | touches auth, secrets, env vars, ports, or config; adds or flips a feature flag; deletes or renames something other modules use; changes how developers build or run the project | Bugs, breaking changes, security issues, devex breakage, and feature-flag leaks, in the diff only. It checks existing PR comments after its own pass. |
| **Will this make the code worse to live with?** | `thermo-nuclear-code-quality-review` | is a feature or refactor of real size; grows a file toward 1,000 lines; adds special-case `if`s to shared paths; introduces new abstractions or helpers | Structural simplifications ("code judo"), file-size and spaghetti warnings, boundary and type issues. Expect proposals to restructure, not nits. |
| **Both** | `code-review`, which runs both passes and merges them into one review (correctness first) | a large PR before merge | One deduplicated review, correctness findings ranked above structural ones. |
| **Neither** | an ordinary review | a small fix, a work-in-progress branch, or an urgent hotfix | No thermo-nuclear pass. The quality review pushes for restructuring that a hotfix should not carry. |

Run a single reviewer directly when only one question applies; reach for `code-review` when both do.

## Testing and QA

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [test-case-design](.claude/skills/test-case-design/SKILL.md) <!-- toolkit-resource: .claude/skills/test-case-design --> | Turn a requirement or user story into positive, negative, and boundary test cases using named test-design techniques. | Astea-authored. | [MIT](.claude/skills/test-case-design/LICENSE) |
| [case-to-test](.claude/skills/case-to-test/SKILL.md) <!-- toolkit-resource: .claude/skills/case-to-test --> | Convert a manual test case into an automated test that follows the repository's existing conventions, or fix a broken test without weakening it. | Astea-authored. | [MIT](.claude/skills/case-to-test/LICENSE) |
| [test-data](.claude/skills/test-data/SKILL.md) <!-- toolkit-resource: .claude/skills/test-data --> | Generate synthetic test data: bulk records, fixtures, seed files, edge-case inputs, or API payload variants. | Astea-authored. | [MIT](.claude/skills/test-data/LICENSE) |
| [exploratory-session](.claude/skills/exploratory-session/SKILL.md) <!-- toolkit-resource: .claude/skills/exploratory-session --> | Prepare exploratory testing charters and test ideas before a session, or turn raw session notes into structured notes afterward. | Astea-authored. | [MIT](.claude/skills/exploratory-session/LICENSE) |
| [failure-triage](.claude/skills/failure-triage/SKILL.md) <!-- toolkit-resource: .claude/skills/failure-triage --> | Group failed test runs, flaky tests, and stack traces by likely shared cause, with ranked, checkable hypotheses. | Astea-authored. | [MIT](.claude/skills/failure-triage/LICENSE) |
| [bug-ticket](.claude/skills/bug-ticket/SKILL.md) <!-- toolkit-resource: .claude/skills/bug-ticket --> | Turn raw bug notes into a structured, reproducible bug ticket for any tracker, and list what is still missing. | Astea-authored. | [MIT](.claude/skills/bug-ticket/LICENSE) |

## Communication and documentation

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [handoff](.claude/skills/handoff/SKILL.md) <!-- toolkit-resource: .claude/skills/handoff --> | Save conversation context as a handoff document so another agent can continue the work. | Imported from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/handoff/LICENSE) |
| [docs-generator](.claude/skills/docs-generator/SKILL.md) <!-- toolkit-resource: .claude/skills/docs-generator --> | Export or refresh issue-tracker tickets as local Markdown project docs. | Astea-authored. | [MIT](.claude/skills/docs-generator/LICENSE) |
| [keep-it-simple](.claude/skills/keep-it-simple/SKILL.md) <!-- toolkit-resource: .claude/skills/keep-it-simple --> | Rewrite or explain in simple language when an answer feels too complex or full of jargon. | Astea-authored. | [MIT](.claude/skills/keep-it-simple/LICENSE) |
| [status-report](.claude/skills/status-report/SKILL.md) <!-- toolkit-resource: .claude/skills/status-report --> | Rewrite test status facts for a specific audience (exec, client, product owner, dev team, or standup) without changing the facts. | Astea-authored. | [MIT](.claude/skills/status-report/LICENSE) |

## Setup and skill authoring

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [harness-fix](.claude/skills/harness-fix/SKILL.md) <!-- toolkit-resource: .claude/skills/harness-fix --> | Turn a recurring harness failure into a durable fix, placed on the narrowest surface that covers it. | Astea-authored. | [MIT](.claude/skills/harness-fix/LICENSE) |
| [setup](.claude/skills/setup/SKILL.md) <!-- toolkit-resource: .claude/skills/setup --> | Configure a repository for Claude Code and Copilot — shared instructions, commands, and the repo-specific conventions and gotchas an agent cannot infer — or project an existing canonical setup into Copilot. | Astea-authored. | [MIT](.claude/skills/setup/LICENSE) |
| [setup-agentic-loop](.claude/skills/setup-agentic-loop/SKILL.md) <!-- toolkit-resource: .claude/skills/setup-agentic-loop --> | Install and configure the `agentic-loop` orchestration workflow and its supporting agents for the repository. | Astea-authored. | [MIT](.claude/skills/setup-agentic-loop/LICENSE) |
| [skill-creator](.claude/skills/skill-creator/SKILL.md) <!-- toolkit-resource: .claude/skills/skill-creator --> | Create or improve skills and evaluate their behavior or triggering accuracy. | Imported from [Anthropic’s skills](https://github.com/anthropics/skills/tree/main/skills/skill-creator). | [Apache-2.0](.claude/skills/skill-creator/LICENSE.txt) |
| [writing-for-agents](.claude/skills/writing-for-agents/SKILL.md) <!-- toolkit-resource: .claude/skills/writing-for-agents --> | Write the documents an agent consumes — skills, `AGENTS.md`/`CLAUDE.md`, and docs reached by a pointer. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/writing-for-agents/LICENSE) |

## Deprecated

Router skills are being retired: they fix the order in which the agent works instead of letting it plan and delegate itself. Each still ships for now with a notice naming its replacement and is no longer installed by `setup`. They will be removed in a future release; re-running `/setup` offers to remove installed copies.

| Skill | Replacement | Origin / upstream | License |
| --- | --- | --- | --- |
| [helm](.claude/skills/helm/SKILL.md) <!-- toolkit-resource: .claude/skills/helm --> | Use `grill-me`, `to-spec`, `to-tickets`, `tdd`, `diagnosing-bugs`, and `reconcile` on their own. | Astea-authored. | [MIT](.claude/skills/helm/LICENSE) |

## Bundled workflows and templates

`setup` includes copies of the development skills above under [templates](.claude/skills/setup/templates), shared-instruction assets, and a [projection CLI and guide](.claude/skills/setup/PROJECTION.md). These are installation material for the same logical skills, not additional skills to choose between; their origins and licenses are the same as the corresponding entries above.

`setup-agentic-loop` bundles the `agentic-loop` workflow listed under Orchestration. Its [agent templates](.claude/skills/setup-agentic-loop/templates/agents) supply an orchestrator to drive slices, an implementer to build them, a reviewer to check results, architecture and security reviewers for focused checks, and a specialist-reviewer template for repository-specific concerns. These roles belong to the installed loop; they are separate from the agents in the [agent catalog](AGENT-CATALOG.md).
