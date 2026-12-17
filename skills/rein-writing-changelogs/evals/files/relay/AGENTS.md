# relay

A command-line tool that connects a project to the AI coding tools installed on the machine.

## Releasing

The GitHub Release description is authored, not generated. Before creating the version tag:

1. Review every change since the previous release tag, the whole version, not the commit list.
2. Write the user-visible story under these headings, in this order, and omit a section with nothing in it:
   `## Breaking Changes`, `## Added`, `## Changed`, `## Fixed`.
3. Keep private references out: no commit hashes, no ticket ids, no links into the private source repository.
4. The notes are the annotated tag's body (`git tag -a vX.Y.Z -F <notes file>`). CI fails on a lightweight tag.
