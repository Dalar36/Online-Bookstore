# Main agent registry example
Merge into existing `~/.openclaw/workspace/AGENTS.md`, do not replace it.

- Single main agent; select exactly one registered absolute project path.
- Read selected AGENTS.md, README.md, Git status and relevant specs before edits.
- If ambiguous, stop and ask. Do not create agents or modify other repositories.
- Report selected path, changes, actual tests and open issues.

Example registry (replace with real path from `pwd`):
- online-bookstore: /Users/STUDENT/Projects/online-bookstore-STUDENT

Check `openclaw agents list` and `openclaw skills list`. Use explicit file reads when project skills are not registered. Do not copy private workspace identity or memory into this repo.
