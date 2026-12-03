// ADR-0048: one board at a workspace root over independent nested
// repositories that the root repository ignores.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseLog } from "../src/runtime/lib/log.mjs";
import { git, gitRepo, run, runError, tempDir } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../src/runtime/bin/catpaw.mjs", import.meta.url));

async function workspace() {
  const root = await gitRepo(await tempDir(), { ".gitignore": "/app/\n/.worktrees/\n/outputs/\n", "README.md": "root\n" });
  await gitRepo(path.join(root, "app"), { "a.txt": "a\n" });
  await mkdir(path.join(root, "app", "src"));
  await writeFile(path.join(root, "app", "src", "b.txt"), "b\n");
  await run(root, "init");
  return root;
}

async function snapshotOf(cwd, id) {
  return (await run(cwd, "status", id, "--json")).data.snapshot;
}

async function exists(file) {
  return stat(file).then(() => true, () => false);
}

test("start in a nested repository records that repository, so its files count", async () => {
  const root = await workspace();
  const app = path.join(root, "app");
  const started = await run(path.join(app, "src"), "start", "in app");
  assert.match(started.text, /\n {2}repos: app \(the repository you are in\)$/);
  assert.deepEqual(started.data.repos, ["app"]);
  const fromRoot = await run(root, "start", "in root");
  assert.deepEqual(fromRoot.data.repos, ["."]);
  assert.doesNotMatch(fromRoot.text, /repos:/);

  const appBefore = await snapshotOf(app, "W-001");
  const rootBefore = await snapshotOf(root, "W-002");
  assert.match(appBefore.detail, /^app@/);
  await writeFile(path.join(app, "a.txt"), "changed\n");
  // The root repository ignores app/, so "." never sees this change.
  assert.notEqual((await snapshotOf(app, "W-001")).id, appBefore.id);
  assert.equal((await snapshotOf(root, "W-002")).id, rootBefore.id);
});

test("explicit --repos keeps its meaning and missing paths are reported", async () => {
  const root = await workspace();
  const app = path.join(root, "app");
  const started = await run(app, "start", "both", "--repos", ".,app,../gone");
  assert.deepEqual(started.data.repos, [".", "app", "../gone"]);
  assert.match(started.text, /warning: repo '\.\.\/gone' not found \(.*gone\)/);
  assert.doesNotMatch(started.text, /repos: /);
});

test("a linked worktree inside the board's directory is recorded by its own path", async () => {
  const root = await workspace();
  const tree = path.join(root, ".worktrees", "app-x");
  git(path.join(root, "app"), "worktree", "add", "-q", "-b", "x", tree);
  assert.deepEqual((await run(tree, "start", "in worktree")).data.repos, [".worktrees/app-x"]);
});

test("a repository outside the board's directory still records '.'", async () => {
  const root = await workspace();
  const other = await gitRepo(await tempDir());
  assert.deepEqual((await run(other, "start", "elsewhere", "--project", root)).data.repos, ["."]);
});

test("init below a board reports it and creates nothing; --project creates one", async () => {
  const root = await workspace();
  const app = path.join(root, "app");
  const reported = await run(app, "init");
  assert.equal(reported.data.created, false);
  assert.equal(reported.data.board, path.join(root, ".catpaw"));
  assert.match(reported.text, /catpaw init --project \./);
  assert.equal(await exists(path.join(app, ".catpaw")), false);

  assert.equal((await run(app, "init", "--project", ".")).data.created, true);
  await run(app, "start", "on the inner board");
  const status = await run(app, "status");
  assert.match(status.text, /^CatPaw: 1 active Work.*\nNote: this board is inside the directory of another board, .*\.catpaw; /);
  assert.equal(status.data.outerBoard, path.join(root, ".catpaw"));
  assert.doesNotMatch((await run(root, "status")).text, /Note: this board/);

  const input = JSON.stringify({ cwd: app });
  const brief = execFileSync("node", [BIN, "hook", "session-start"], { cwd: app, input, encoding: "utf8" });
  assert.match(brief, /active Work in .*app, most recently active first.*\nNote: this board is inside/);
});

test("--output is stored relative to the board's directory, or absolute outside it", async () => {
  const root = await workspace();
  const app = path.join(root, "app");
  await run(app, "start", "x");
  await mkdir(path.join(root, "outputs", "app"), { recursive: true });
  await writeFile(path.join(root, "outputs", "app", "run.log"), "ok\n");
  const outside = path.join(await tempDir(), "elsewhere.log");
  await writeFile(outside, "ok\n");
  const relOutside = path.relative(app, outside);
  await run(app, "check", "W-001", "passed", "ok", "--output", "../outputs/app/run.log", "--output", relOutside);
  const log = parseLog(await readFile(path.join(root, ".catpaw/work/W-001/LOG.md"), "utf8"));
  assert.deepEqual(log.find((e) => e.kind === "check").output, ["outputs/app/run.log", outside]);
  assert.equal((await runError(app, "start", "y", "--repos")).code, "ERR_ARGS");
});
