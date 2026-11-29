import { randomBytes } from "node:crypto";
import { appendFile, link, mkdir, open, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const LOCK_STALE_MS = 60_000;

export async function writeAtomic(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  const handle = await open(temp, "w");
  try {
    await handle.writeFile(text);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

export async function appendText(file, text) {
  await mkdir(path.dirname(file), { recursive: true });
  await appendFile(file, text);
}

// A lock is stale when its holder process is gone, or when it is older than
// any read-modify-write could take. Commands never hold it while running checks.
// Reads the holder pid and age from one open handle, so both describe the same
// lock instance even if it is released and re-taken meanwhile.
async function lockState(file) {
  let handle;
  try {
    handle = await open(file, "r");
  } catch (error) {
    if (error.code === "ENOENT") return { gone: true };
    throw error;
  }
  try {
    const [text, info] = await Promise.all([handle.readFile("utf8"), handle.stat()]);
    const pid = Number(text.trim());
    let dead = false;
    if (pid > 0) {
      try {
        process.kill(pid, 0);
      } catch (error) {
        dead = error.code === "ESRCH";
      }
    }
    return { stale: dead || Date.now() - info.mtimeMs > LOCK_STALE_MS, ino: info.ino };
  } finally {
    await handle.close();
  }
}

// Remove the stale lock only if the path still holds that same inode. A lock
// taken by a live process in between is moved back instead of deleted.
export async function removeStale(file, ino) {
  const aside = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.stale`;
  try {
    await rename(file, aside);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  if ((await stat(aside)).ino !== ino) {
    try {
      await link(aside, file);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  await rm(aside, { force: true });
}

export async function withLock(file, fn, { timeoutMs = 15_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  for (let delay = 5; ; delay = Math.min(delay * 2, 200)) {
    try {
      const handle = await open(file, "wx");
      await handle.writeFile(`${process.pid}\n`);
      await handle.close();
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const state = await lockState(file);
      if (state.gone) continue;
      if (state.stale) {
        await removeStale(file, state.ino);
        continue;
      }
      if (Date.now() > deadline) {
        throw Object.assign(new Error(`Board is locked by another catpaw process (${file}).`), { code: "ERR_LOCKED" });
      }
      await sleep(delay);
    }
  }
  try {
    return await fn();
  } finally {
    await rm(file, { force: true });
  }
}
