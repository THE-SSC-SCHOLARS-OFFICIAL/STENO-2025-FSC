#!/usr/bin/env bash
# usage: bash push.sh https://github.com/USER/REPO.git
set -e
[ -n "$1" ] || { echo "Repo URL do: bash push.sh <url>"; exit 1; }
[ -d .git ] || git init
git add -A
git commit -m "Steno hub" || echo "Nothing new to commit"
git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "$1"
git push -u origin main
