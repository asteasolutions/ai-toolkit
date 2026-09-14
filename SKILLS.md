# Skill catalog

Each entry links to its instructions and identifies its origin and license. **Astea-authored** means an original Astea skill; **adapted** means an external skill modified by Astea; **imported** means externally authored material retained in the toolkit. Origins follow the recorded provenance and per-resource licenses, not a comparison with the latest upstream version.

Skills are grouped by their primary function, including workflows installed by another skill. Installation details appear in their entries and the bundled workflow notes below.

## Orchestration

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [helm](.claude/skills/helm/SKILL.md) <!-- toolkit-resource: .claude/skills/helm --> | Drive development through intent, plan, execution, and reconciliation while keeping the developer in control. | Astea-authored. | [MIT](.claude/skills/helm/LICENSE) |
| [agentic-loop](.claude/skills/setup-agentic-loop/templates/agentic-loop/SKILL.md) <!-- toolkit-resource: .claude/skills/setup-agentic-loop/templates/agentic-loop --> | Orchestrate implementation, verification, and independent review after approving a spec and its slices once. Installed by [setup-agentic-loop](.claude/skills/setup-agentic-loop/SKILL.md). | Astea-authored. | [MIT](.claude/skills/setup-agentic-loop/LICENSE) |

## Intent gathering and planning

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [grill-me](.claude/skills/grill-me/SKILL.md) <!-- toolkit-resource: .claude/skills/grill-me --> | Stress-test a plan, decision, or idea through a focused interview before committing to it. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/grill-me/LICENSE) |
| [to-spec](.claude/skills/to-spec/SKILL.md) <!-- toolkit-resource: .claude/skills/to-spec --> | Turn settled intent into a thin plan on a work-tree leaf document, ready for implementation. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/to-spec/LICENSE) |
| [to-tickets](.claude/skills/to-tickets/SKILL.md) <!-- toolkit-resource: .claude/skills/to-tickets --> | Split a larger goal into vertical slices and local work-tree documents; publish to GitHub when requested. | Adapted from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/to-tickets/LICENSE) |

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

## Communication and documentation

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [handoff](.claude/skills/handoff/SKILL.md) <!-- toolkit-resource: .claude/skills/handoff --> | Save conversation context as a handoff document so another agent can continue the work. | Imported from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/handoff/LICENSE) |
| [docs-generator](.claude/skills/docs-generator/SKILL.md) <!-- toolkit-resource: .claude/skills/docs-generator --> | Export or refresh issue-tracker tickets as local Markdown project docs. | Astea-authored. | [MIT](.claude/skills/docs-generator/LICENSE) |
| [keep-it-simple](.claude/skills/keep-it-simple/SKILL.md) <!-- toolkit-resource: .claude/skills/keep-it-simple --> | Rewrite or explain in simple language when an answer feels too complex or full of jargon. | Astea-authored. | [MIT](.claude/skills/keep-it-simple/LICENSE) |

## Setup and skill authoring

| Skill | Purpose and when to use it | Origin / upstream | License |
| --- | --- | --- | --- |
| [setup](.claude/skills/setup/SKILL.md) <!-- toolkit-resource: .claude/skills/setup --> | Configure a repository for Claude Code and Copilot, or project an existing canonical setup into Copilot. | Astea-authored. | [MIT](.claude/skills/setup/LICENSE) |
| [setup-agentic-loop](.claude/skills/setup-agentic-loop/SKILL.md) <!-- toolkit-resource: .claude/skills/setup-agentic-loop --> | Install and configure the `agentic-loop` orchestration workflow and its supporting agents for the repository. | Astea-authored. | [MIT](.claude/skills/setup-agentic-loop/LICENSE) |
| [skill-creator](.claude/skills/skill-creator/SKILL.md) <!-- toolkit-resource: .claude/skills/skill-creator --> | Create or improve skills and evaluate their behavior or triggering accuracy. | Imported from [Anthropic’s skills](https://github.com/anthropics/skills/tree/main/skills/skill-creator). | [Apache-2.0](.claude/skills/skill-creator/LICENSE.txt) |
| [writing-great-skills](.claude/skills/writing-great-skills/SKILL.md) <!-- toolkit-resource: .claude/skills/writing-great-skills --> | Apply the reference vocabulary and principles for writing predictable skill instructions. | Imported from [Matt Pocock’s skills](https://github.com/mattpocock/skills). | [MIT](.claude/skills/writing-great-skills/LICENSE) |

## Bundled workflows and templates

`setup` includes copies of the development skills above under [templates](.claude/skills/setup/templates), shared-instruction assets, and a [projection CLI and guide](.claude/skills/setup/PROJECTION.md). These are installation material for the same logical skills, not additional skills to choose between; their origins and licenses are the same as the corresponding entries above.

`setup-agentic-loop` bundles the `agentic-loop` workflow listed under Orchestration. Its [agent templates](.claude/skills/setup-agentic-loop/templates/agents) supply an orchestrator to drive slices, an implementer to build them, a reviewer to check results, architecture and security reviewers for focused checks, and a specialist-reviewer template for repository-specific concerns. These roles belong to the installed loop; they are separate from the agents in the [agent catalog](AGENT-CATALOG.md).
