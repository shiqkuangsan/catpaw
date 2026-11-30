import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmod, mkdir, rm, symlink, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { takeSnapshot } from "../src/runtime/lib/snapshot.mjs";
import { git, gitRepo, project, run, runError, tempDir } from "./helpers.mjs";

const SNAPSHOT = fileURLToPath(new URL("../src/runtime/lib/snapshot.mjs", import.meta.url));

async function nested(files) {
  const dir = await tempDir();
  for (const name of Object.keys(files)) await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
  return gitRepo(dir, files);
}

async function id(dir, repos = ["."]) {
  return (await takeSnapshot(dir, repos, path.join(dir, ".catpaw"))).id;
}

test("committing checked content leaves the snapshot unchanged", async () => {
  const dir = await nested({ "a.txt": "a\n", "sub/b.txt": "b\n" });
  await writeFile(path.join(dir, "a.txt"), "changed\n");
  await writeFile(path.join(dir, "new file.txt"), "new\n");
  await writeFile(path.join(dir, "文件.txt"), "中文\n");
  await symlink("a.txt", path.join(dir, "link"));
  await rm(path.join(dir, "sub/b.txt"));
  const dirty = await id(dir);
  git(dir, "add", "-A");
  assert.equal(await id(dir), dirty, "staging");
  git(dir, "commit", "-qm", "same content");
  assert.equal(await id(dir), dirty, "commit");
  git(dir, "commit", "-q", "--allow-empty", "-m", "empty");
  assert.equal(await id(dir), dirty, "a commit that changes no file");
});

test("any change of content, a new file or a removed file changes the snapshot", async () => {
  const dir = await gitRepo(await tempDir(), { "a.txt": "a\n", "b.txt": "b\n" });
  const seen = new Set([await id(dir)]);
  const step = async (label, change) => {
    await change();
    const now = await id(dir);
    assert.ok(!seen.has(now), label);
    seen.add(now);
  };
  // Same size, written right after the commit: must not hide behind stat data.
  await step("tracked edit of equal size", () => writeFile(path.join(dir, "a.txt"), "z\n"));
  git(dir, "commit", "-qam", "edit");
  await step("untracked file", () => writeFile(path.join(dir, "c.txt"), "c\n"));
  await step("untracked edit", () => writeFile(path.join(dir, "c.txt"), "d\n"));
  await step("removed tracked file", () => rm(path.join(dir, "b.txt")));
  await step("symlink", () => symlink("a.txt", path.join(dir, "l")));
  await step("symlink retargeted", async () => {
    await rm(path.join(dir, "l"));
    await symlink("c.txt", path.join(dir, "l"));
  });
  await step("rename", () => git(dir, "mv", "a.txt", "renamed.txt"));
});

test("ignored files, file modes and the board are not part of the snapshot", async () => {
  const dir = await gitRepo(await tempDir(), { "a.txt": "a\n", ".gitignore": "build/\n" });
  const before = await id(dir);
  await mkdir(path.join(dir, "build"));
  await writeFile(path.join(dir, "build/out.js"), "x\n");
  await mkdir(path.join(dir, ".catpaw/work"), { recursive: true });
  await writeFile(path.join(dir, ".catpaw/work/x.md"), "x\n");
  await chmod(path.join(dir, "a.txt"), 0o755);
  assert.equal(await id(dir), before);
});

test("a repository given as a subdirectory covers only that directory", async () => {
  const dir = await nested({ "app/a.txt": "a\n", "docs/d.txt": "d\n" });
  const before = await id(dir, ["app"]);
  await writeFile(path.join(dir, "docs/d.txt"), "changed\n");
  await writeFile(path.join(dir, "docs/new.txt"), "n\n");
  assert.equal(await id(dir, ["app"]), before);
  await writeFile(path.join(dir, "app/a.txt"), "changed\n");
  assert.notEqual(await id(dir, ["app"]), before);
});

test("a repository with no commit yet has a snapshot that survives the first commit", async () => {
  const dir = await tempDir();
  git(dir, "init", "-q");
  await writeFile(path.join(dir, "a.txt"), "a\n");
  const before = await id(dir);
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "first");
  assert.equal(await id(dir), before);
});

test("risk high Work can finish after its checked content is committed", async () => {
  const dir = await project();
  await run(dir, "start", "Feature", "--risk", "high");
  await writeFile(path.join(dir, "a.txt"), "feature\n");
  await run(dir, "check", "W-001", "passed", "tests");
  await run(dir, "check", "W-001", "passed", "review", "--independent");
  git(dir, "commit", "-qam", "feature");
  assert.match((await run(dir, "finish", "W-001")).text, /W-001 done/);
  assert.match((await run(dir, "status", "W-001")).text, /Code: unchanged since finish/);
  await writeFile(path.join(dir, "a.txt"), "later\n");
  assert.match((await run(dir, "status", "W-001")).text, /Code: changed since finish/);
  assert.equal((await run(dir, "gate")).exitCode, 0);
});

test("a change after the checks still needs them again", async () => {
  const dir = await project();
  await run(dir, "start", "Feature", "--risk", "high");
  await run(dir, "check", "W-001", "passed", "tests");
  await run(dir, "check", "W-001", "passed", "review", "--independent");
  await writeFile(path.join(dir, "a.txt"), "after\n");
  git(dir, "commit", "-qam", "after");
  assert.equal((await runError(dir, "finish", "W-001")).code, "ERR_RULES");
});

// Found by an independent review of the first version, 2026-11-30.

test("a subdirectory repository reads its own files, not same-named ones at the top", async () => {
  const dir = await nested({ "package.json": "top\n", "pkg/package.json": "pkg\n" });
  const seen = new Set([await id(dir, ["pkg"])]);
  for (const text of ["one\n", "two\n"]) {
    await writeFile(path.join(dir, "pkg/package.json"), text);
    const now = await id(dir, ["pkg"]);
    assert.ok(!seen.has(now), `tracked ${text.trim()}`);
    seen.add(now);
  }
  const committed = await id(dir, ["pkg"]);
  git(dir, "commit", "-qam", "pkg");
  assert.equal(await id(dir, ["pkg"]), committed, "commit");
  await writeFile(path.join(dir, "package.json"), "top changed\n");
  await writeFile(path.join(dir, "README.md"), "top\n");
  assert.equal(await id(dir, ["pkg"]), committed, "outside the directory");
  await writeFile(path.join(dir, "pkg/README.md"), "v1\n");
  const first = await id(dir, ["pkg"]);
  await writeFile(path.join(dir, "pkg/README.md"), "v2\n");
  assert.notEqual(await id(dir, ["pkg"]), first, "untracked with a same-named file at the top");
});

test("files Git is told not to watch are still read", async () => {
  const dir = await gitRepo(await tempDir(), { "f.txt": "one\n", "g.txt": "one\n" });
  git(dir, "update-index", "--assume-unchanged", "f.txt");
  git(dir, "update-index", "--skip-worktree", "g.txt");
  const before = await id(dir);
  await writeFile(path.join(dir, "f.txt"), "two\n");
  const afterF = await id(dir);
  assert.notEqual(afterF, before);
  await writeFile(path.join(dir, "g.txt"), "two\n");
  assert.notEqual(await id(dir), afterF);
});

test("a file replaced by a link or a directory changes the snapshot once", async () => {
  const dir = await gitRepo(await tempDir(), { a: "b", b: "B\n", c: "c\n" });
  const before = await id(dir);
  await rm(path.join(dir, "a"));
  await symlink("b", path.join(dir, "a"));
  const linked = await id(dir);
  assert.notEqual(linked, before, "link with the same blob as the file");
  await rm(path.join(dir, "c"));
  await mkdir(path.join(dir, "c"));
  await writeFile(path.join(dir, "c/d"), "d\n");
  const replaced = await id(dir);
  assert.notEqual(replaced, linked);
  git(dir, "add", "-A");
  assert.equal(await id(dir), replaced, "staging");
  git(dir, "commit", "-qm", "types");
  assert.equal(await id(dir), replaced, "commit");
});

test("a nested repository counts by the commit it has checked out", async () => {
  const dir = await gitRepo(await tempDir());
  const inner = await gitRepo(path.join(dir, "inner"), { "x.txt": "x\n" });
  const before = await id(dir);
  await writeFile(path.join(inner, "x.txt"), "y\n");
  git(inner, "commit", "-qam", "inner change");
  const moved = await id(dir);
  assert.notEqual(moved, before);
  git(dir, "add", "inner");
  assert.equal(await id(dir), moved, "added as a gitlink");
});

test("a repository that cannot be read never matches an earlier snapshot", async () => {
  const dir = await gitRepo(await tempDir());
  await writeFile(path.join(dir, ".git/index"), "garbage");
  const first = await takeSnapshot(dir, ["."], path.join(dir, ".catpaw"));
  const second = await takeSnapshot(dir, ["."], path.join(dir, ".catpaw"));
  assert.match(first.detail, /unreadable/);
  assert.notEqual(first.id, second.id);
});

// Found on the second pass of the same review.

test("a removed file marked skip-worktree by hand is seen as removed", async () => {
  const dir = await gitRepo(await tempDir(), { "h.txt": "one\n", "k.txt": "k\n" });
  git(dir, "update-index", "--skip-worktree", "h.txt");
  const before = await id(dir);
  await rm(path.join(dir, "h.txt"));
  assert.notEqual(await id(dir), before);
});

test("a link kept as a plain file is the same link after touch", async () => {
  const dir = await gitRepo(await tempDir(), { target: "t\n" });
  await symlink("target", path.join(dir, "l"));
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "link");
  git(dir, "config", "core.symlinks", "false");
  await rm(path.join(dir, "l"));
  git(dir, "checkout", "--", "l");
  const before = await id(dir);
  const later = new Date(Date.now() + 5000);
  await utimes(path.join(dir, "l"), later, later);
  assert.equal(await id(dir), before);
  await writeFile(path.join(dir, "l"), "other");
  assert.notEqual(await id(dir), before);
});

test("a repository inherited from the environment does not answer for a submodule", async () => {
  const root = await tempDir();
  const lib = await gitRepo(path.join(root, "lib"), { "x.txt": "x\n" });
  const dir = await gitRepo(path.join(root, "app"));
  git(dir, "-c", "protocol.file.allow=always", "submodule", "add", "-q", lib, "sub");
  git(dir, "commit", "-qm", "sub");
  const run = () => execFileSync(process.execPath, ["--input-type=module", "-e",
    `import { takeSnapshot } from ${JSON.stringify(SNAPSHOT)}; console.log((await takeSnapshot(${JSON.stringify(dir)}, ["."], ${JSON.stringify(path.join(dir, ".catpaw"))})).id)`,
  ], { encoding: "utf8", env: { ...process.env, GIT_DIR: path.join(dir, ".git") } }).trim();
  assert.equal(run(), await id(dir));
});
