# ADR-0047: Snapshot By File Content

Status: Accepted

Accepted by the user on 2026-11-30 ("授权, 按你思路, 瘦身/改造 执行吧"), in
answer to an assessment of the implementation that named this as the one part
that was not the best fit for the position.

Date: 2026-11-30

## Context

A Check is bound to a snapshot and counts only while that snapshot is the
current one. Since ADR-0035 the snapshot of a repository was `HEAD` plus a
hash of the uncommitted changes against it.

That identity changes when checked content is committed, although no file
changed. Recorded effects:

- The policy had to prescribe an order, "finish, then commit", and a repair,
  "if you committed first, run the checks again". An Agent that committed
  first had to tend to CatPaw before it could finish.
- On the first real order with several sessions (Atlas, 2026-11-30, see
  ADR-0046), the lead's commit of one lane's files took another lane's Checks
  off the current snapshot while the checked file had not changed.
- A done record named a `HEAD` that the delivery commit then replaced; the
  lead noted that the record did not lead to the commit.
- ADR-0046 proposed a second kind of Check scope, partly to keep a Check
  valid across a commit. It is deferred.

## Decision

The snapshot of a repository is the content of its files. For each file under
the repository path, tracked or untracked and not ignored, it takes the path
and the blob id Git would store for the file as it is in the worktree. The
snapshot id is a hash of that list over all repositories of the Work.

- It does not depend on `HEAD`, on what is staged, or on whether a file is
  tracked. Committing or staging checked content leaves it unchanged.
- Any change of a file's content, a new file, a removed file or a rename
  changes it.
- Blob ids come from the index for files Git reports as unmodified and from
  `git hash-object` by path for the rest, so clean filters and line-ending
  conversion apply and the id of a file is the same before and after it is
  committed. A symbolic link counts by its link text and is told apart from
  a file with the same bytes. A submodule or an untracked nested repository
  counts by the commit it has checked out, not by changes inside it;
  register it with `--repos` to have those covered.
- Files marked skip-worktree or assume-unchanged are read all the same, and
  a submodule set to be ignored is still looked at.
- Not part of it: ignored files, file modes, and the board, as before for
  the first and last. A changed executable bit alone no longer changes the
  snapshot.
- CatPaw writes nothing to the repository: no objects, no index refresh. A
  clean filter that Git runs may keep its own files; Git LFS stores objects
  under `.git/lfs`.
- If Git cannot list the repository, the snapshot is marked unreadable and
  equals no other snapshot, so no Check counts on it.
- `HEAD` stays in the detail of each record (`repo@<head>+<content>`), for
  the record only.
- A directory that is not a Git repository is hashed by walking it, as
  before.

Ids carry the prefix `c-`. Ids recorded before 5.7.0 have none; they
included `HEAD` and cannot be compared with the new ones.

`status <id>` gains two lines, both information:

- for a done Work finished on 5.7.0 or later: whether the code is unchanged
  or changed since finish;
- for an unfinished Work that has Checks recorded before 5.7.0: that they
  are bound to a commit and need to be run again to count.

The completion rules, `finish` and `gate` are unchanged: they compare
snapshot ids as before. No command, field or record type is added.

## Consequences

- Finishing and committing can happen in either order. The policy paragraph
  that prescribed the order is replaced by a description of what the
  snapshot is.
- In a shared worktree, another session's commit no longer affects a Check.
  Another session's write to a file still does: the snapshot stays
  whole-repository. Per-file scope remains deferred (ADR-0046).
- On upgrade, the Checks of unfinished Work stop counting once, because
  their ids are of the old kind; `risk: high` Work in flight needs its
  Checks again. Done Work is not affected: `gate` compares recorded ids with
  each other and takes no new snapshot for it.
- Cost measured on 2026-11-30: `status <id>` on this repository 0.10 s before
  and after; on a synthetic repository of 20,000 files with 300 modified and
  300 untracked, 0.18 s after and 0.20 s before. Output grows by at most one
  line.

## Not Done

- `gate` without an id still audits only the records of done Work. Comparing
  the pushed code with finish snapshots was considered and left out: code
  moves on after a Work is done, so every later change would be reported.
- Showing which files changed since a Check. It needs a stored file list per
  Check, which is the manifest of ADR-0046.
- Removing `convert` and schema 3 reading. One schema 2 board still exists on
  the user's machine (an archive copy), so the conversion stays until the
  user decides about it.

## Review

An independent sub-agent tried to break the first version in scratch
repositories on 2026-11-30. It found, and the code now handles with a test
for each: a repository given as a subdirectory read same-named files from
the top of the repository; a failed Git listing read as "unchanged";
skip-worktree and assume-unchanged files; an ignored submodule; an untracked
nested repository; a file replaced by a link with the same bytes; a tracked
file replaced by a directory. It confirmed staging, commits, renames,
conflicts, unusual file names, attributes and filters at the top of a
repository, links, an empty repository, a sha256 repository, linked
worktrees and sparse checkout.

A second pass on the corrected code confirmed those and found four more,
also handled with tests: a file marked skip-worktree by hand and then
removed; a repository or index inherited through `GIT_DIR` and related
variables answering for a submodule; a link kept as a plain file where
`core.symlinks` is off; an entry that is both skip-worktree and
assume-unchanged.

## Known Limits

- A file stored with CRLF in the index while `core.autocrlf` is true: the
  snapshot can change on `touch` or on staging without a change of content.
  A false "changed", which costs a rerun.
- An edit that keeps size and modification time, with `core.trustctime`
  off, is not seen; Git itself reports the file as clean.
- Changes inside a submodule or nested repository that is not registered
  with `--repos`.
- A file that cannot be read counts as "unreadable" whatever it holds.
- Not tested: paths that are not valid UTF-8, Git LFS beyond one run by the
  reviewer, timing on a large real monorepo.

## References

- [ADR-0035](0035-catpaw-5-delivery-ledger-and-minimal-concepts.md)
- [ADR-0045](0045-board-guidance-and-completion-proof.md): guidance first
- [ADR-0046](0046-checks-on-a-file-set-and-views-for-several-sessions.md)
