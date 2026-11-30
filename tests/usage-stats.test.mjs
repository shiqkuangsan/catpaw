import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(new URL("../docs/evaluations/tools/usage-stats.py", import.meta.url));
const probe = spawnSync("python3", ["--version"], { encoding: "utf8" });
const options = { skip: probe.error?.code === "ENOENT" ? "python3 is not installed" : false };
const PRIVATE = "private-record-body-sentinel";
const zero = () => ({
  works: 0, status: { open: 0, blocked: 0, done: 0, dropped: 0 },
  same_day_done: 0, parent: 0, risk_high: 0, checks: 0, run: 0,
  result: { passed: 0, failed: 0, blocked: 0, "not-run": 0 },
  independent: 0, gap: { add: 0, accept: 0, close: 0 }, next_notes: 0,
});

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "catpaw-usage-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function board(root, name) {
  const dir = path.join(root, name, ".catpaw");
  await mkdir(path.join(dir, "work"), { recursive: true });
  return dir;
}

async function work(dir, id, fields = {}, entries = []) {
  const target = path.join(dir, "work", id);
  await mkdir(target, { recursive: true });
  const data = { id, title: PRIVATE, created: "2026-11-02", status: "open", ...fields };
  await writeFile(path.join(target, "WORK.md"), `---\n${Object.entries(data).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join("\n")}\n---\n${PRIVATE}\n`);
  await writeFile(path.join(target, "LOG.md"), entries.map((e) =>
    `<!-- catpaw ${JSON.stringify({ at: "2026-11-02T12:00:00Z", ...e })} -->\n${PRIVATE}\n`
  ).join("") + '(catpaw) {"kind":"check","result":"failed"}\n');
}

function run(...args) {
  const result = spawnSync("python3", [SCRIPT, ...args], { encoding: "utf8" });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.ok(!(result.stdout + result.stderr).includes(PRIVATE));
  for (const arg of args) assert.ok(!(result.stdout + result.stderr).includes(arg));
  return result;
}

function read(...args) {
  const result = run(...args);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout);
}

function counts(value) {
  const { input_sha256, ...rest } = value;
  assert.match(input_sha256, /^[a-f0-9]{64}$/);
  return rest;
}

test("usage statistics exclude pre-cutoff and imported Works with all their events", options, async (t) => {
  const dir = await board(await fixture(t), "native");
  const events = [
    { kind: "check", result: "failed", run: { exit: 1 }, by: "independent" },
    { kind: "gap", action: "add" }, { kind: "note", next: "hash" },
  ];
  await work(dir, "old", { created: "2026-11-01", risk: "high", parent: "P" }, events);
  await work(dir, "converted", {}, [{ kind: "note", imported: true }, ...events]);
  await work(dir, "boundary", {}, [{ kind: "note", imported: false }]);
  await work(dir, "string-imported", {}, [{ kind: "note", imported: "true" }]);
  await work(dir, "utc-before", { created: "2026-11-02T00:30:00+01:00" }, events);
  const expected = { ...zero(), works: 2, status: { open: 2, blocked: 0, done: 0, dropped: 0 } };
  const output = read(dir);
  assert.equal(output.cutoff, "2026-11-02");
  assert.deepEqual(counts(output.boards.A), expected);
  assert.deepEqual(output.total, expected);
});

test("usage statistics count every Check, Gap and Next event and aggregate boards", options, async (t) => {
  const root = await fixture(t);
  const a = await board(root, "first-private-board");
  const b = await board(root, "second-private-board");
  await work(a, "private-work-id", { parent: "P", risk: "high" }, [
    { kind: "check", result: "passed", run: { exit: 0 }, by: "independent", at: "2026-11-01T12:00:00Z" },
    { kind: "check", result: "failed", run: true, by: "self" },
    { kind: "check", result: "blocked", run: false },
    { kind: "check", result: "not-run" },
    { kind: "check", result: "passed", run: null, by: "independent" },
    { kind: "gap", action: "add", id: "G1" }, { kind: "gap", action: "add", id: "G1" },
    { kind: "gap", action: "accept", id: "G1" }, { kind: "gap", action: "close", id: "G1" },
    { kind: "note", next: "hash" }, { kind: "note", next: "" }, { kind: "note" },
    { kind: "check", result: "passed", next: "not-a-note" },
  ]);
  await work(b, "blocked", { status: "blocked", parent: "", risk: "low" });
  await work(b, "dropped", { status: "dropped", parent: null });
  const expectedA = { ...zero(), works: 1, status: { open: 1, blocked: 0, done: 0, dropped: 0 },
    parent: 1, risk_high: 1, checks: 6, run: 2,
    result: { passed: 3, failed: 1, blocked: 1, "not-run": 1 }, independent: 2,
    gap: { add: 2, accept: 1, close: 1 }, next_notes: 2 };
  const expectedB = { ...zero(), works: 2, status: { open: 0, blocked: 1, done: 0, dropped: 1 } };
  const output = read(a, b);
  assert.deepEqual(counts(output.boards.A), expectedA);
  assert.deepEqual(counts(output.boards.B), expectedB);
  assert.deepEqual(output.total, { ...expectedA, works: 3, status: { open: 1, blocked: 1, done: 0, dropped: 1 } });
  assert.ok(!JSON.stringify(output).includes("private-work-id"));
  assert.deepEqual(read(a, b), output);
});

test("same-day done uses UTC and the latest completion regardless of log order", options, async (t) => {
  const dir = await board(await fixture(t), "dates");
  const early = { kind: "done", at: "2026-11-02T23:00:00Z" };
  const late = { kind: "done", at: "2026-11-03T01:00:00Z" };
  await work(dir, "oldest-first", { status: "done" }, [early, late]);
  await work(dir, "newest-first", { status: "done" }, [late, early]);
  await work(dir, "utc-same-day", { status: "done", created: "2026-11-03T00:30:00+02:00" },
    [{ kind: "done", at: "2026-11-02T23:30:00Z" }]);
  await work(dir, "event-utc-date", { status: "done" },
    [{ kind: "done", at: "2026-11-03T00:30:00+02:00" }]);
  await work(dir, "reopened", {}, [early]);
  assert.deepEqual(read(dir).total, { ...zero(), works: 5,
    status: { open: 1, blocked: 0, done: 4, dropped: 0 }, same_day_done: 2 });
});

test("usage statistics reject literal and resolved worktree boards and duplicate boards", options, async (t) => {
  const root = await fixture(t);
  const normal = await board(root, "normal");
  const nested = await board(root, ".worktrees/lane");
  const alias = path.join(root, "alias");
  const nestedAlias = path.join(root, "nested-alias");
  await symlink(normal, alias);
  await symlink(nested, nestedAlias);
  for (const args of [[nested], [nestedAlias], [normal, normal], [normal, alias]]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, `Board ${args.length === 1 ? "A" : "B"}: cannot read valid board input\n`);
  }
});

test("invalid record errors do not expose record bodies", options, async (t) => {
  const dir = await board(await fixture(t), "invalid-private-board");
  await work(dir, "invalid", {}, [{ kind: "check", result: PRIVATE }]);
  const result = run(dir);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, "Board A: cannot read valid board input\n");
});
