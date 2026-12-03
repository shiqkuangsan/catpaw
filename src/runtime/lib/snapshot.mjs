// Snapshot: for each repository in scope, the content of its files, tracked
// and untracked, as path plus the blob id Git would store. It does not depend
// on HEAD or on what is staged, so committing checked content leaves the
// snapshot unchanged. Ignored files, file modes and the board are not part of
// it. HEAD is kept in the detail for the record only.

import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { access, constants, lstat, readdir, readlink } from "node:fs/promises";
import path from "node:path";

export const CONTENT_PREFIX = "c-";
const WALK_SKIP = new Set([".git", ".catpaw", "node_modules", "dist", ".DS_Store"]);

// Every call names its directory. A repository or index inherited from the
// environment (inside a Git hook, for example) would answer for the wrong
// one, and pathspec magic (the board exclusion) must not be switched off.
const GIT_ENV = { ...process.env };
for (const name of [
  "DIR", "WORK_TREE", "INDEX_FILE", "PREFIX", "COMMON_DIR", "OBJECT_DIRECTORY",
  "LITERAL_PATHSPECS", "GLOB_PATHSPECS", "NOGLOB_PATHSPECS", "ICASE_PATHSPECS",
]) delete GIT_ENV[`GIT_${name}`];

function run(dir, args, input) {
  return new Promise((resolve) => {
    const child = spawn("git", ["-C", dir, ...args], {
      env: GIT_ENV,
      stdio: [input == null ? "ignore" : "pipe", "pipe", "ignore"],
    });
    const chunks = [];
    child.stdout.on("data", (chunk) => chunks.push(chunk));
    child.on("error", () => resolve({ code: -1, out: "" }));
    child.on("close", (code) => resolve({ code, out: Buffer.concat(chunks).toString("utf8") }));
    if (input != null) {
      child.stdin.on("error", () => {});
      child.stdin.end(input);
    }
  });
}

function hashFile(file, hash) {
  return new Promise((resolve, reject) => {
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", resolve);
  });
}

async function hashEntry(file, hash) {
  const info = await lstat(file);
  if (info.isSymbolicLink()) hash.update(`link:${await readlink(file)}`);
  else if (info.isFile()) await hashFile(file, hash);
}

// A listing that failed must not read as "nothing changed".
async function listing(dir, args) {
  const result = await run(dir, args);
  if (result.code !== 0) throw new Error(`git ${args[0]} failed`);
  return result.out.split("\0").filter(Boolean);
}

// Blob ids as Git would store the files: by path, so clean filters and
// line-ending conversion apply and the id equals the index entry after a commit.
// --stdin-paths resolves its lines from the top of the repository, whatever
// the directory, so it runs there with full paths. It also reads lines and
// unquotes a leading double quote; such paths go one by one.
async function blobIds(top, prefix, dir, paths) {
  const ids = new Map();
  const readable = [];
  for (const rel of paths) {
    if (await access(path.join(dir, rel), constants.R_OK).then(() => true, () => false)) readable.push(rel);
    else ids.set(rel, "unreadable");
  }
  const plain = readable.filter((rel) => !/[\n\r]|^"/.test(prefix + rel));
  if (plain.length) {
    const batch = await run(top, ["hash-object", "--stdin-paths"], `${plain.map((rel) => prefix + rel).join("\n")}\n`);
    const out = batch.out.split("\n").filter(Boolean);
    if (batch.code === 0 && out.length === plain.length) plain.forEach((rel, i) => ids.set(rel, out[i]));
  }
  for (const rel of readable) {
    if (ids.has(rel)) continue;
    const one = await run(dir, ["hash-object", "--", rel]);
    ids.set(rel, one.code === 0 ? one.out.trim() : "unreadable");
  }
  return ids;
}

// The commit checked out in a nested repository or submodule, or null.
async function nestedHead(full) {
  const sub = await run(full, ["rev-parse", "--show-prefix", "HEAD"]);
  const [prefix, commit] = sub.code === 0 ? sub.out.split("\n") : [];
  return prefix === "" && commit ? commit : null;
}

const LINK = "link:";

async function gitState(dir, exclude) {
  // Asked one at a time: a path may itself hold a line break.
  const where = await run(dir, ["rev-parse", "--show-toplevel"]);
  if (where.code !== 0) return null;
  const top = where.out.replace(/\n$/, "");
  const prefix = (await run(dir, ["rev-parse", "--show-prefix"])).out.replace(/\n$/, "");
  const setting = async (name) => (await run(dir, ["config", "--type=bool", name])).out.trim();
  const head = await run(dir, ["rev-parse", "--verify", "-q", "HEAD"]);
  const pathspec = ["--", ".", ...exclude.map((rel) => `:(exclude)${rel}`)];
  const files = new Map();
  const gitlinks = new Set();
  const links = new Set();
  const sparse = new Set();
  const look = new Set();
  for (const record of await listing(dir, ["ls-files", "-s", "-v", "-z", ...pathspec])) {
    const tab = record.indexOf("\t");
    const [tag, mode, blob, stage] = record.slice(0, tab).split(" ");
    const rel = record.slice(tab + 1);
    if (stage === "0") files.set(rel, mode === "120000" ? LINK + blob : blob);
    if (mode === "160000") gitlinks.add(rel);
    if (mode === "120000") links.add(rel);
    // Git does not report changes to entries marked skip-worktree or
    // assume-unchanged, or to a submodule set to be ignored; look ourselves.
    if (tag.toUpperCase() === "S") sparse.add(rel);
    if (stage !== "0" || mode === "160000" || tag !== "H") look.add(rel);
  }
  for (const rel of await listing(dir, ["diff-files", "--name-only", "-z", "--relative", ...pathspec])) look.add(rel);
  // An untracked nested repository is listed as "name/".
  for (const rel of await listing(dir, ["ls-files", "--others", "--exclude-standard", "-z", ...pathspec])) {
    look.add(rel.replace(/\/$/, ""));
  }
  // Skip-worktree set by hand, with no sparse checkout, hides nothing.
  if (sparse.size && (await setting("core.sparseCheckout")) !== "true") sparse.clear();
  // Where the file system has no links, Git keeps a link as a plain file
  // holding the link text.
  const plainLinks = links.size > 0 && (await setting("core.symlinks")) === "false";
  const regular = [];
  for (const rel of look) {
    const full = path.join(dir, rel);
    const info = await lstat(full).catch(() => null);
    if (!info) {
      // A file left out by sparse checkout is absent on purpose.
      if (!sparse.has(rel)) files.delete(rel);
    } else if (info.isSymbolicLink()) {
      const blob = await run(dir, ["hash-object", "--no-filters", "--stdin"], await readlink(full));
      files.set(rel, blob.code === 0 ? LINK + blob.out.trim() : "unreadable");
    } else if (info.isFile() && plainLinks && links.has(rel)) {
      const blob = await run(dir, ["hash-object", "--no-filters", "--", rel]);
      files.set(rel, blob.code === 0 ? LINK + blob.out.trim() : "unreadable");
    } else if (info.isFile()) regular.push(rel);
    else if (info.isDirectory()) {
      // A submodule or nested repository counts by the commit it has checked
      // out. A tracked file replaced by a plain directory is gone; what the
      // directory holds is listed on its own.
      const commit = await nestedHead(full);
      if (commit) files.set(rel, commit);
      else if (!gitlinks.has(rel)) files.delete(rel);
    } else files.set(rel, "special");
  }
  for (const [rel, blob] of await blobIds(top, prefix, dir, regular)) files.set(rel, blob);
  const hash = createHash("sha256");
  for (const rel of [...files.keys()].sort()) hash.update(`${rel}\0${files.get(rel)}\n`);
  return { head: head.code === 0 ? head.out.trim() : "nohead", diff: hash.digest("hex") };
}

async function walkState(dir) {
  const hash = createHash("sha256");
  async function walk(current) {
    const entries = (await readdir(current, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      if (WALK_SKIP.has(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else {
        hash.update(`\0${path.relative(dir, full)}\0`);
        await hashEntry(full, hash);
      }
    }
  }
  await walk(dir);
  return { head: "nogit", diff: hash.digest("hex") };
}

// The top of the Git working tree that contains dir, or null.
export async function workTreeTop(dir) {
  const result = await run(dir, ["rev-parse", "--show-toplevel"]);
  return result.code === 0 && result.out.trim() ? result.out.trim() : null;
}

export async function takeSnapshot(projectRoot, repos, boardDir) {
  const states = [];
  for (const repo of repos) {
    const dir = path.resolve(projectRoot, repo);
    const rel = path.relative(dir, boardDir);
    const exclude = rel && !rel.startsWith("..") && !path.isAbsolute(rel) ? [rel] : [];
    let state;
    try {
      await lstat(dir);
    } catch {
      state = { head: "missing", diff: "missing" };
    }
    try {
      state ??= (await gitState(dir, exclude)) ?? (await walkState(dir));
    } catch {
      // The state could not be read. It must not equal any other snapshot,
      // or a Check would count for code nobody could look at.
      state = { head: "unreadable", diff: `unreadable-${randomBytes(8).toString("hex")}` };
    }
    states.push({ repo, ...state });
  }
  // The "c-" prefix tells these ids from the ones before 5.7.0, which
  // included HEAD and so cannot be compared with them.
  const digest = createHash("sha256")
    .update(states.map((s) => `${s.repo}=${s.diff}`).join("\n"))
    .digest("hex")
    .slice(0, 16);
  const id = `${CONTENT_PREFIX}${digest}`;
  const detail = states.map((s) => `${s.repo}@${s.head.slice(0, 12)}+${s.diff.slice(0, 12)}`).join(" ");
  return { id, detail };
}
