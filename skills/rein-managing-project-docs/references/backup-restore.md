# Back up and restore

Section 9 of SKILL.md.

The project's `docs/process/` is the original; the store holds a copy. Copying goes one way, from the project to the
store.

- **Back up**: `docs.mjs backup` (one project) or `docs.mjs backup --all` (every project listed for this computer). It
  commits in the store and never pushes; say so, and leave pushing to the user.
- **New computer or wiped folder**: `docs.mjs init` (no question), then `docs.mjs restore`.
- **`backup` stopped**: it says why; do what it says, and never use `--force` unless the user said to overwrite.
  - The store's copy changed since this computer's last backup (another computer's backup was pulled in): run
    `docs.mjs restore`, then `backup`.
  - `restore` lists files changed on both sides: show the user both versions (the store's is under
    `<store>/projects/<project>/`); put the content they choose in `docs/process/`; then `docs.mjs backup --force`.
  - The store's copy has uncommitted changes (someone edited it by hand): show the user; they decide which side wins.
- **Pulling and pushing the store** between computers is the user's: `git pull` / `git push` in the store. Suggest it
  when they switch computers; do not run it unasked.
