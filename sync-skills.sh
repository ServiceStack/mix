#!/usr/bin/env bash
# Copy the AI Agent skills in the project templates to the skills/* gists, used by:
#
#   npx add-in skills-react
#   npx add-in skills-vue
#   npx add-in skills-blazor
#   npx add-in skills-razor     (Razor Pages and MVC)
#
# Usage: ./sync-skills.sh
#
# Edit skills in the templates, not here, then run ./sync_skills.sh in NetCoreTemplates before running this.
# This only updates the folders. Run the x-publish alias in each changed folder, e.g. skills/react, to update its gist.
# AGENTS.md isn't included as it's specific to each project, and add-in would replace an existing one.

set -euo pipefail
cd "$(dirname "$0")"

TEMPLATES=$(cd "${NETCORE_TEMPLATES_DIR:-../../NetCoreTemplates}" && pwd)

templates_for() {
    case "$1" in
        react)  echo "nextjs" ;;
        vue)    echo "vue-spa" ;;
        blazor) echo "blazor" ;;
        razor)  echo "razor mvc" ;;
    esac
}

"$TEMPLATES/sync_skills.sh" --check > /dev/null || { echo "Run $TEMPLATES/sync_skills.sh first, the templates have different skills" >&2; exit 1; }

for name in react vue blazor razor; do
    to="skills/$name/.claude/skills"
    rm -rf "$to"
    mkdir -p "$to"
    for template in $(templates_for "$name"); do
        rsync -a --exclude .DS_Store "$TEMPLATES/$template/.claude/skills/" "$to/"
    done
    echo "skills-$name: $(ls "$to" | tr '\n' ' ')"
done
git status --short skills
