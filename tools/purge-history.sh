#!/usr/bin/env bash
# Rewrites git history to drop personal save captures and large deleted images
# (~1.9 GB of blobs). Run once, by the repo owner, AFTER the cleanup branch is merged.
#
# Every collaborator must re-clone afterwards, and open PRs must be rebased.
#
# Requirements: git-filter-repo (pip install git-filter-repo).
# Usage:
#   git clone --mirror https://github.com/SheruShafiq/FF7-REBIRTH-SAVE-EDITOR.git rebirth-mirror
#   cd rebirth-mirror
#   bash /path/to/tools/purge-history.sh
#   git push --force --mirror origin
set -euo pipefail

if ! command -v git-filter-repo >/dev/null 2>&1; then
  echo "git-filter-repo is not installed (pip install git-filter-repo)." >&2
  exit 1
fi

if [ "$(git rev-parse --is-bare-repository)" != "true" ]; then
  echo "Run this inside a fresh 'git clone --mirror' of the repository." >&2
  exit 1
fi

echo "Repository size before:"
git count-objects -vH | grep size-pack

# Test fixtures live in src/test/fixtures and are kept.
git filter-repo --force --invert-paths \
  --path saves/ \
  --path output/ \
  --path .playwright-cli/ \
  --path public/game-assets/icons/folios/folio.png \
  --path public/game-assets/usable/U_Com_Billboard_SkillTree_TreeBg_04.png

# filter-repo drops the origin remote as a safety measure; restore it for the push.
if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin https://github.com/SheruShafiq/FF7-REBIRTH-SAVE-EDITOR.git
fi

git reflog expire --expire=now --all
git gc --prune=now --aggressive

echo "Repository size after:"
git count-objects -vH | grep size-pack
echo "Review the result, then: git push --force --mirror origin"
