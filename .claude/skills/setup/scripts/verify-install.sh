#!/usr/bin/env bash
# Static verification suite for a /setup install.
#   Usage: verify-install.sh <target-repo> [--no-skills] [--no-stance] [--no-knowledge]
#     --no-skills     workflow skills declined: skip the workflow-skill checks
#     --no-stance     stance declined: skip the stance-section checks
#     --no-knowledge  the AGENTS.md content plan was declined: this run wrote none. The
#                     structural knowledge checks still run — an existing brownfield section
#                     is the developer's, kept as it stands, but still verified for shape.
# Checks everything provable in-process. Cross-harness runtime discovery (does /reconcile appear
# in each harness?) is NOT checkable here — /setup emits a manual checklist for that.
# Repo-knowledge CONTENT is likewise not checkable here: whether a line is genuinely
# non-inferable, whether it is true, whether the most important gotcha is missing, and how
# many lines a repo honestly warrants are all judgment. This script proves the container is
# well-formed; the preview-and-confirm gate in SKILL.md is what protects the contents.
set -uo pipefail

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES_DIR="$SCRIPT_DIR/../templates"
T="."; SKILLS=1; STANCE=1; KNOWLEDGE=1
for a in "$@"; do case "$a" in
  --no-skills) SKILLS=0 ;;
  --no-stance) STANCE=0 ;;
  --no-knowledge) KNOWLEDGE=0 ;;
  *) T="$a" ;;
esac; done

CORE_SKILLS=(grill-me to-spec to-tickets tdd codebase-design diagnosing-bugs improve-codebase-architecture reconcile harness-fix)
KNOWLEDGE_HEADINGS=("## Conventions that differ from the defaults" "## Gotchas" "## Boundaries" "## Where things live when it is surprising")
# Sections /setup writes itself. A pointer inside one of these is this run's; the same
# pointer anywhere else is the developer's existing prose, which migration leaves alone.
HEALTH_HEADING="## Keeping this file healthy"
STANCE_HEADING="## Working stance — developer-led"
AGENTS_MAX_BYTES=$((12 * 1024))  # 12 KiB — well under Codex's 32 KiB silent truncation

# Emit the non-blank body lines under the given headings ("|"-separated; no heading
# contains a pipe). A heading outside the set closes the region, so trailing sections
# are never counted. Used both for the repo-knowledge checks and to scope the pointer
# checks to the sections /setup itself writes.
section_body_lines() {
  awk -v headings="$1" '
    BEGIN { n = split(headings, h, "|") }
    /^## / {
      inside = 0
      for (i = 1; i <= n; i++) if ($0 == h[i]) inside = 1
      next
    }
    inside && NF { print }
  ' "$T/AGENTS.md"
}
pass=0; fail=0
chk(){ if eval "$2"; then printf '  ✅ %s\n' "$1"; pass=$((pass+1)); else printf '  ❌ %s\n' "$1"; fail=$((fail+1)); fi; }

echo "Verifying install at: $T (skills=$SKILLS stance=$STANCE knowledge=$KNOWLEDGE)"
echo "-- always --"
chk "AGENTS.md present" '[ -f "$T/AGENTS.md" ]'
chk "AGENTS.md: no unfilled {{ }} placeholders (NEEDS CLARIFICATION is allowed)" '[ -f "$T/AGENTS.md" ] && ! grep -q "{{" "$T/AGENTS.md"'
chk "AGENTS.md: no leftover <!-- fill: --> template comments" '[ -f "$T/AGENTS.md" ] && ! grep -q "<!-- fill:" "$T/AGENTS.md"'
chk "AGENTS.md: under ${AGENTS_MAX_BYTES} bytes (12 KiB)" '[ -f "$T/AGENTS.md" ] && [ "$(wc -c < "$T/AGENTS.md")" -le "$AGENTS_MAX_BYTES" ]'
if [ -f "$T/AGENTS.md" ] && [ "$(wc -c < "$T/AGENTS.md")" -gt "$AGENTS_MAX_BYTES" ]; then
  printf '     ↳ %s bytes. On a brownfield file this usually predates the run: offer the\n' "$(wc -c < "$T/AGENTS.md" | tr -d ' ')"
  printf '       content plan (references/content-plan.md) rather than cutting to fit the cap.\n'
fi
chk "AGENTS.md: Test (single) command present" 'grep -q "Test (single):" "$T/AGENTS.md" 2>/dev/null'
# Self-improvement is part of the automatic base — it survives a declined stance.
chk "AGENTS.md: self-improvement loop present (base, not stance)" 'grep -q "Keeping this file healthy" "$T/AGENTS.md" 2>/dev/null'
if [ "$SKILLS" = 1 ]; then
  chk "AGENTS.md: /harness-fix pointer present (skills installed)" 'grep -q "/harness-fix" "$T/AGENTS.md" 2>/dev/null'
else
  # Only a pointer this run wrote can dangle. The automatic base ships the /harness-fix
  # sentence and the template's fill-comment says to swap in the inline wording when the
  # skills are declined — so check the section /setup owns, where missing that swap shows
  # up, and ignore any mention elsewhere in the file, which is the developer's.
  chk "AGENTS.md: no dangling /harness-fix pointer in '$HEALTH_HEADING' (workflow skills declined)" \
    '! section_body_lines "$HEALTH_HEADING" | grep -q "/harness-fix"'
fi
chk ".scratch/ gitignored" 'grep -qx ".scratch/" "$T/.gitignore" 2>/dev/null'
if [ -f "$T/.github/copilot-instructions.md" ]; then
  chk "copilot-instructions.md does NOT reference AGENTS.md (Copilot loads it natively)" '! grep -q "AGENTS.md" "$T/.github/copilot-instructions.md"'
fi

if [ "$SKILLS" = 1 ]; then
  echo "-- workflow skills (selected) --"
  missing=""
  for s in "${CORE_SKILLS[@]}"; do [ -f "$T/.claude/skills/$s/SKILL.md" ] || missing="$missing $s"; done
  chk "${#CORE_SKILLS[@]} core skills present under .claude/skills/${missing:+ (missing:$missing)}" '[ -z "$missing" ]'
  bundle_missing=""; installed_missing=""
  for s in "${CORE_SKILLS[@]}"; do
    template_dir="$TEMPLATES_DIR/$s"
    if [ ! -d "$template_dir" ]; then
      bundle_missing="$bundle_missing $s/"
      continue
    fi
    template_file_count=0
    while IFS= read -r template_file; do
      template_file_count=$((template_file_count+1))
      relative_path=${template_file#"$template_dir/"}
      [ -f "$T/.claude/skills/$s/$relative_path" ] || installed_missing="$installed_missing $s/$relative_path"
    done < <(find "$template_dir" -type f -print)
    [ "$template_file_count" -gt 0 ] || bundle_missing="$bundle_missing $s/"
  done
  chk "core skill folders match bundled templates${bundle_missing:+ (missing template bundles:$bundle_missing)}${installed_missing:+ (missing installed files:$installed_missing)}" '[ -z "$bundle_missing" ] && [ -z "$installed_missing" ]'
  chk ".claude/skills is a real directory (not a symlink)" '[ -d "$T/.claude/skills" ] && [ ! -L "$T/.claude/skills" ]'
else echo "  – workflow skills declined (checks skipped)"; fi

HEADINGS_JOINED=$(IFS='|'; printf '%s' "${KNOWLEDGE_HEADINGS[*]}")
# These two run whether or not knowledge was selected. An empty heading or a broken link is
# a defect regardless of who wrote the section, and a declined run can still be pointed at a
# brownfield file that has both. What declining changes is only that this run adds nothing:
# migration item 8 keeps existing sections exactly as they stand, so absence is never
# asserted — that would fail a self-documented repo and aim the repair path at its content.
if [ "$KNOWLEDGE" = 1 ]; then echo "-- repo knowledge (selected) --"
else echo "  – repo knowledge declined (nothing written; existing sections are the developer's)"; fi
empty_headings=""
for hd in "${KNOWLEDGE_HEADINGS[@]}"; do
  if grep -Fxq "$hd" "$T/AGENTS.md" 2>/dev/null; then
    body=$(section_body_lines "$hd")
    [ -n "$body" ] || empty_headings="$empty_headings '$hd'"
  fi
done
chk "AGENTS.md: no empty knowledge heading${empty_headings:+ (empty:$empty_headings)}" '[ -z "$empty_headings" ]'
# Knowledge LENGTH is not gated here: the inclusion test sets it, and a repo with many
# genuine traps earns many lines. The 12 KiB cap above is the only size backstop.
broken_links=""
while IFS= read -r target; do
  case "$target" in
    http*|"#"*|"") continue ;;
  esac
  [ -e "$T/${target%%#*}" ] || broken_links="$broken_links $target"
done < <(section_body_lines "$HEADINGS_JOINED" | grep -o '](\([^)]*\))' | sed 's/^](//; s/)$//')
chk "AGENTS.md: knowledge links resolve${broken_links:+ (missing:$broken_links)}" '[ -z "$broken_links" ]'

if [ "$STANCE" = 1 ]; then
  echo "-- stance (selected) --"
  chk "AGENTS.md: stance section present" 'grep -q "^## Working stance" "$T/AGENTS.md" 2>/dev/null'
  chk "AGENTS.md: developer-led stance present" 'grep -q "developer-led" "$T/AGENTS.md" 2>/dev/null'
  if [ "$SKILLS" = 1 ]; then
    # /helm is the pointer an earlier /setup wrote. A re-run leaves an existing stance section
    # untouched unless migration item 9 is approved, so the legacy pointer still counts.
    chk "AGENTS.md: workflow pointer present (/reconcile, or legacy /helm) (skills installed)" 'grep -qE "/reconcile|/helm" "$T/AGENTS.md" 2>/dev/null'
  else
    # Scoped to the stance section for the same reason as /harness-fix above.
    chk "AGENTS.md: no dangling /reconcile or /helm pointer in '$STANCE_HEADING' (workflow skills declined)" \
      '! section_body_lines "$STANCE_HEADING" | grep -qE "/reconcile|/helm"'
  fi
else echo "  – stance not written (stance checks skipped)"; fi

echo "-- conditional (only for wired harnesses) --"
if [ -f "$T/CLAUDE.md" ] || [ -L "$T/CLAUDE.md" ] || [ -e "$T/.claude" ]; then
  chk "[claude] CLAUDE.md is a real file (not a symlink)" '[ -f "$T/CLAUDE.md" ] && [ ! -L "$T/CLAUDE.md" ]'
  chk "[claude] CLAUDE.md imports @AGENTS.md" 'grep -q "@AGENTS.md" "$T/CLAUDE.md" 2>/dev/null'
else echo "  – claude not wired (skipped)"; fi
S="$T/.vscode/settings.json"
chk "[copilot] .vscode/settings.json present" '[ -f "$S" ]'
chk "[copilot] chat.useAgentsMdFile: true" '[ -f "$S" ] && grep -q "\"chat.useAgentsMdFile\"[[:space:]]*:[[:space:]]*true" "$S"'
chk "[copilot] chat.useClaudeMdFile: false" '[ -f "$S" ] && grep -q "\"chat.useClaudeMdFile\"[[:space:]]*:[[:space:]]*false" "$S"'
chk "[copilot] chat.includeApplyingInstructions: true" '[ -f "$S" ] && grep -q "\"chat.includeApplyingInstructions\"[[:space:]]*:[[:space:]]*true" "$S"'
chk "[copilot] chat.includeReferencedInstructions: true" '[ -f "$S" ] && grep -q "\"chat.includeReferencedInstructions\"[[:space:]]*:[[:space:]]*true" "$S"'
chk "[copilot] chat.agentSkillsLocations includes .claude/skills" '[ -f "$S" ] && grep -A3 "\"chat.agentSkillsLocations\"" "$S" | grep -q "\.claude/skills\"[[:space:]]*:[[:space:]]*true"'
chk "[copilot] chat.agentFilesLocations: .github/agents on, .claude/agents off" '[ -f "$S" ] && grep -A4 "\"chat.agentFilesLocations\"" "$S" | grep -q "\.github/agents\"[[:space:]]*:[[:space:]]*true" && grep -A4 "\"chat.agentFilesLocations\"" "$S" | grep -q "\.claude/agents\"[[:space:]]*:[[:space:]]*false"'
chk "[copilot] chat.instructionsFilesLocations: .github/instructions on, .claude/rules off" '[ -f "$S" ] && grep -A4 "\"chat.instructionsFilesLocations\"" "$S" | grep -q "\.github/instructions\"[[:space:]]*:[[:space:]]*true" && grep -A4 "\"chat.instructionsFilesLocations\"" "$S" | grep -q "\.claude/rules\"[[:space:]]*:[[:space:]]*false"'

echo "-- result --"
echo "PASS=$pass FAIL=$fail"
[ "$fail" = "0" ] || { echo "INSTALL INCOMPLETE — fix the failures above and re-run." >&2; exit 1; }
echo "Install verified."
