# ADR-0048: One Board Over Nested Repositories

Status: Accepted

Accepted by the user on 2026-12-03 ("Yes, do 5.8.0"), in answer to the
proposal of three fixes and the list of what stays out.

Date: 2026-12-03

## Context

The user works in a workspace whose root is a repository committed only
locally. Independent repositories sit in its root, each with its own Git, and
the root `.gitignore` lists them. One board lives at the root; the user said
on 2026-12-02, through the Atlas lead: no board, `.local` or output folders
in the nested repositories, everything at the workspace root.

CatPaw already resolves a board by walking up from the working directory, so
a session in a nested repository finds the root board. What went wrong,
recorded on the Atlas workspace on 2026-12-02 and 2026-12-03:

- `start` without `--repos` records `["."]`, the board's own directory. The
  root repository ignores the nested ones, so the snapshot of `.` contains
  none of their files. 57 of the board's 69 Work have `["."]`, among them the
  open FR-043 about `lowcode-frontend`: its Checks stay current whatever
  happens in that repository.
- `catpaw init` run inside a nested repository created a board there. Three
  nested repositories grew their own boards (one with 255 Work); the lead
  merged them by hand, with id clashes and repository paths that were
  relative to the old board.
- A merged Work carries `../lowcode-qa-agent`, which resolves outside the
  workspace to a directory that does not exist. Nothing said so when the
  Work was started; `status` only shows it later.
- `--output` is stored as typed, relative to the directory the Agent was in,
  so the same file is recorded under different paths from different places.

The Atlas lead also proposed making the workspace a built-in concept: a
directory layout (`outputs/`, `temp/`, `.secrets/`, `deliverables/`), a
`catpaw path` command, `init --space`, an `adopt` command for old boards, and
`gate` checks for stray folders in nested repositories.

## Decision

1. `start` without `--repos` records the repository the Agent is in: the
   top of the Git working tree that contains the working directory, as a
   path from the board's directory. When that top is the board's directory,
   or is not inside it (a board in a subdirectory of a repository, or
   `--project` pointing elsewhere), it records `.` as before. A linked
   worktree inside the board's directory is recorded by its own path. The
   output names the repository when it is not `.`. An explicit `--repos`
   keeps its meaning, paths from the board's directory, so `.,../other`
   for sibling repositories still works.
2. `start` warns about each repository path that does not exist, with the
   path it resolved to. It still starts the Work.
3. `init` below a directory that has a board reports that board and creates
   nothing. `init --project <dir>` creates a board there all the same.
4. `status` and the session-start brief print one note when the board in use
   sits inside the directory of another board, since Work recorded in one
   does not show in the other.
5. `check --output` stores a path inside the board's directory relative to
   it, and any other path as an absolute path.

No concept, field, command or record type is added. Existing records are not
rewritten.

## Not Adopted

- The workspace as a concept, its layout and `catpaw path`. CatPaw is a
  delivery ledger; where generated files, temporary files and secrets go is
  the workspace's own convention. It belongs in the workspace root's
  `AGENTS.md` and, where scripts need it, in one script at the workspace
  root, which removes the duplicate root detection without CatPaw knowing
  about folders it does not use.
- `init --space`: the same reason; `init` keeps creating only the board.
- `adopt`: a one-off migration. The three boards are merged and archived
  under `.catpaw/archive/`; no other workspace waits for one. If another
  appears, a procedure in the maintainer docs comes before a command.
- `gate` checks for stray folders: `gate` refuses pushes, and the user has
  decided that new behaviour guides rather than refuses. Folders other than
  `.catpaw` are not CatPaw's concern. A nested board is reported by item 4.

## Consequences

- New Work started in a nested repository is bound to that repository's
  files. Work that spans the root and nested repositories still names them
  with `--repos`.
- Existing Work keeps its `repos`. An open Work whose `["."]` should have
  covered a nested repository has to be corrected by editing `repos` in
  `WORK.md`; its Checks then no longer count and need to be run again.
  CatPaw does not detect this case, because `.` is also the right value for
  Work about the root.
- Work started inside a linked worktree is bound to the worktree. Once the
  worktree is removed the repository is missing, its snapshot changes and
  earlier Checks stop counting, as with an explicit `--repos` today; finish
  before removing the worktree, or start the Work from the main checkout.
- `status` and the session-start hook walk up from the board once more to
  look for an outer board: a few directory checks per call.
- A typed `--output` outside the board's directory is now stored absolute,
  so it no longer depends on where the Agent stood.
