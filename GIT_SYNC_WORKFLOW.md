# Git Sync & Pull Request Workflow (`GIT_SYNC_WORKFLOW.md`)

This repository uses a strict **Feature Branch → Atomic Push → Pull Request → Merge** workflow to maximize clean, trackable GitHub contributions and keep `main` protected.

## Workflow Steps

1. **Create a Feature Branch from `main`**
   - Never commit directly to `main`.
   - Always branch off `main` for each task or sync batch:
     ```bash
     git checkout main && git pull origin main
     git checkout -b <type>/<short-slug>
     ```
     *(e.g., `feat/auth-fix`, `docs/git-sync-workflow`, `chore/sync-updates`)*

2. **1 Change = 1 Commit = 1 Push**
   - Stage, commit, and push **each logical file/change individually** to the feature branch:
     ```bash
     git add -- <file>
     git commit -m "<type>(<scope>): <concise description>"
     git push -u origin <branch>
     ```
   - Never batch unrelated changes into a single commit.
   - Never commit `.env`, `.DS_Store`, or secrets.

3. **Create a Pull Request**
   - Once all atomic commits are pushed to the feature branch, open a Pull Request targeting `main`:
     ```bash
     gh pr create --base main --head <branch> --title "<PR title>" --body "<summary>"
     ```

4. **Merge the Pull Request into `main` (Keep Feature Branch)**
   - Merge the Pull Request into `main` (via GitHub PR merge, not direct push to `main`). **Do not delete the feature branch.**
     ```bash
     gh pr merge <branch> --merge
     ```
   - Sync local `main` afterwards:
     ```bash
     git checkout main && git pull origin main
     ```
