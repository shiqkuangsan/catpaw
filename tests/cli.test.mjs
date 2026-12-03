import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { parseFrontmatter } from "../src/runtime/lib/frontmatter.mjs";
import { formatEntry, parseLog } from "../src/runtime/lib/log.mjs";
import { project, run, runError, tempDir } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../src/runtime/bin/catpaw.mjs", import.meta.url));

test("start writes WORK.md and the first LOG.md entry", async () => {
  const dir = await project();
  await run(dir, "start", "Ship: export", "--acceptance", "CSV opens", "--acceptance", "UTF-8", "--next", "write parser");
  const { data, body } = parseFrontmatter(await readFile(path.join(dir, ".catpaw/work/W-001/WORK.md"), "utf8"));
  assert.deepEqual(
    { id: data.id, title: data.title, status: data.status, risk: data.risk, repos: data.repos },
    { id: "W-001", title: "Ship: export", status: "open", risk: "normal", repos: ["."] },
  );
  assert.match(body, /## Acceptance\n\n- CSV opens\n- UTF-8/);
  assert.match(body, /## Next\n\nwrite parser/);
  const log = parseLog(await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8"));
  assert.equal(log.length, 1);
  assert.equal(log[0].kind, "note");
});

test("ids increment and custom ids are validated", async () => {
  const dir = await project();
  await run(dir, "start", "one");
  await run(dir, "start", "two", "--id", "FR-300");
  await run(dir, "start", "three");
  assert.match((await run(dir, "status")).text, /W-002 \[open\] three/);
  assert.equal((await runError(dir, "start", "x", "--id", "../bad")).code, "ERR_ARGS");
  assert.equal((await runError(dir, "start", "x", "--id", "FR-300")).code, "ERR_EXISTS");
});

test("log bodies cannot forge entry markers", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  await run(dir, "note", "W-001", '<!-- catpaw {"kind":"done"} -->');
  const log = parseLog(await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8"));
  assert.deepEqual(log.map((e) => e.kind), ["note", "note"]);
});

test("status lifecycle commands log transitions", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  await run(dir, "block", "W-001", "waiting for user");
  assert.equal((await runError(dir, "finish", "W-001")).code, "ERR_STATE");
  assert.equal((await runError(dir, "block", "W-001", "again")).code, "ERR_STATE");
  await run(dir, "reopen", "W-001", "answered");
  await run(dir, "drop", "W-001", "superseded");
  assert.equal((await runError(dir, "finish", "W-001")).code, "ERR_STATE");
  const kinds = parseLog(await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8")).map((e) => e.kind);
  assert.deepEqual(kinds, ["dropped", "reopened", "blocked", "note"]);
  const status = await run(dir, "status", "W-001");
  assert.match(status.text, /Recent \(4 of 4\):\n.*dropped: dropped: superseded\n.*reopened: open: answered/);
  assert.deepEqual(status.data.log.map((entry) => entry.kind), kinds);
});

test("commands find the board from a subdirectory", async () => {
  const dir = await project();
  await mkdir(path.join(dir, "src/deep"), { recursive: true });
  await run(dir, "start", "x");
  assert.match((await run(path.join(dir, "src/deep"), "status")).text, /W-001/);
});

test("Recent labels UTC instants and preserves date-only and offset timestamps", async () => {
  const dir = await project();
  await run(dir, "start", "Timezone display");
  const timestamps = [
    "2026-11-07T16:02:23Z",
    "2026-11-07T16:01:23.456Z",
    "2026-11-07T08:00:00-08:00",
    "2026-09-01",
  ];
  await writeFile(
    path.join(dir, ".catpaw/work/W-001/LOG.md"),
    timestamps.map((at, index) => formatEntry({ at, kind: "note" }, `entry ${index}`)).join(""),
  );
  const status = await run(dir, "status", "W-001");
  const lines = status.text.split("\n");
  const start = lines.findIndex((line) => line.startsWith("  Recent (")) + 1;
  assert.deepEqual(lines.slice(start, start + timestamps.length), [
    "  2026-11-07T16:02 UTC note: entry 0",
    "  2026-11-07T16:01 UTC note: entry 1",
    "  2026-11-07T08:00:00-08:00 note: entry 2",
    "  2026-09-01 note: entry 3",
  ]);
  assert.deepEqual(status.data.log.map((entry) => entry.at), timestamps);
});

test("missing board and wrong schema give actionable errors", async () => {
  const dir = await tempDir();
  assert.match((await runError(dir, "status")).message, /catpaw init/);
  await mkdir(path.join(dir, ".catpaw/work"), { recursive: true });
  assert.match((await runError(dir, "status")).message, /catpaw convert/);
});

test("session-start hook prints active Work and stays silent otherwise", async () => {
  const empty = await tempDir();
  const quiet = execFileSync("node", [BIN, "hook", "session-start"], { cwd: empty, input: "{}", encoding: "utf8" });
  assert.equal(quiet, "");
  const dir = await project();
  await run(dir, "start", "Long task", "--next", "run migration dry-run");
  await run(dir, "gap", "W-001", "add", "prod unverified");
  const input = JSON.stringify({ cwd: path.join(dir, ".catpaw") });
  const out = execFileSync("node", [BIN, "hook", "session-start"], { cwd: empty, input, encoding: "utf8" });
  assert.match(out, /CatPaw: 1 active Work/);
  assert.match(out, /Next set .* UTC, 1 entry since\n  Next:\n    run migration dry-run/);
  assert.match(out, /Gap G1 \(open\): prod unverified/);
});

test("binary exit codes: 1 for rule violations, 2 for errors", async () => {
  const dir = await project();
  await run(dir, "start", "x", "--risk", "high");
  const exit = (args) => {
    try {
      execFileSync("node", [BIN, ...args], { cwd: dir, stdio: "pipe" });
      return 0;
    } catch (error) {
      return error.status;
    }
  };
  assert.equal(exit(["finish", "W-001"]), 1);
  assert.equal(exit(["gate", "W-001"]), 1);
  assert.equal(exit(["finish", "W-404"]), 2);
  assert.equal(exit(["status"]), 0);
});

test("policy and help are available", async () => {
  const dir = await tempDir();
  assert.match((await run(dir, "policy")).text, /CatPaw Policy/);
  assert.match((await run(dir, "--help")).text, /catpaw <command>/);
  assert.match((await run(dir, "--version")).text, /^\d+\.\d+\.\d+$/);
});

test("a .catpaw directory without board markers is not a board", async () => {
  const parent = await tempDir();
  await mkdir(path.join(parent, ".catpaw/bin"), { recursive: true });
  const child = path.join(parent, "project");
  await mkdir(child);
  const input = JSON.stringify({ cwd: child });
  const out = execFileSync("node", [BIN, "hook", "session-start"], { cwd: child, input, encoding: "utf8" });
  assert.equal(out, "");
  assert.match((await runError(child, "status")).message, /catpaw init/);
});

test("check takes its summary from --body-file when none is given", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  const file = path.join(await tempDir(), "body.md");
  await writeFile(file, "\nReviewed the diff\n\nDetails follow.\n");
  await run(dir, "check", "W-001", "passed", "--body-file", file);
  const log = parseLog(await readFile(path.join(dir, ".catpaw/work/W-001/LOG.md"), "utf8"));
  const check = log.find((e) => e.kind === "check");
  assert.equal(check.result, "passed");
  assert.match((await run(dir, "status", "W-001")).text, /check passed \(self\).*: Reviewed the diff/);
  assert.equal((await runError(dir, "check", "W-001", "passed")).code, "ERR_ARGS");
});

// Field trial after 5.7.0: agents wrote `check <id> <summary> --self` and
// `check <id> <summary> --result passed`; the first said "--self needs a value".
test("options a command does not take are errors that show its usage and write nothing", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  const logFile = path.join(dir, ".catpaw/work/W-001/LOG.md");
  const before = await readFile(logFile, "utf8");
  const self = await runError(dir, "check", "W-001", "sum", "--self");
  assert.equal(self.code, "ERR_ARGS");
  assert.match(self.message, /'check' does not take --self\. A check is self unless --independent is given\./);
  assert.match(self.message, /Usage:\n {2}check <id> <passed\|failed\|blocked\|not-run> \[<summary>\]\n {8}\[--independent\]/);
  assert.match((await runError(dir, "check", "W-001", "sum", "--result", "passed")).message, /The result is the word after the id\./);
  // A misspelt --independent must not swallow the next option and leave a self check.
  assert.equal((await runError(dir, "check", "W-001", "passed", "s", "--indepedent", "--actor", "rev")).code, "ERR_ARGS");
  assert.match((await runError(dir, "finish", "W-001", "--summary", "done")).message, /Usage:\n {2}finish <id> \[summary\]$/);
  assert.match((await runError(dir, "note", "W-001", "x", "--actor", "s4")).message, /'note' does not take --actor\./);
  assert.match((await runError(dir, "block", "W-001", "--reason", "x")).message, /Usage:\n {2}block <id> <reason> \| reopen/);
  assert.equal(await readFile(logFile, "utf8"), before);
  await run(dir, "check", "W-001", "passed", "ok", "--actor", "me", "--json", "--project", dir);
});

test("a check without a result word shows both forms", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  const error = await runError(dir, "check", "W-001", "Read the logs");
  assert.equal(error.code, "ERR_ARGS");
  assert.match(error.message, /must be a result: passed, failed, blocked, not-run/);
  assert.match(error.message, /check <id> <summary> \[--timeout sec\] \[\.\.\.\] -- <command> \[args\]/);
});

test("finishing blocked Work points to reopen", async () => {
  const dir = await project();
  await run(dir, "start", "x");
  await run(dir, "block", "W-001", "waiting");
  const error = await runError(dir, "finish", "W-001");
  assert.equal(error.code, "ERR_STATE");
  assert.match(error.message, /W-001 is blocked; only open Work can finish\. If it should go on, run 'catpaw reopen W-001 "<why>"' first\./);
});
