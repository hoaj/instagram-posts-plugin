// The last reading of each account, kept in the state dir so that asking twice costs Instagram (and a proxy) one request.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureStateDir, stateDir, writePrivateJson } from "../runtime/session";
import site from "../site";
import type { Reading } from "./posts";

/** How old a cached reading may be, in minutes, when the caller does not say. */
export const DEFAULT_MAX_AGE = 60;

const file = (user: string) => join(stateDir(site), "posts", `${user}.json`);

/** The cached reading, when it is younger than `maxAge` minutes. */
export function cached(user: string, maxAge: number, now = Date.now()): Reading | undefined {
  try {
    const r = JSON.parse(readFileSync(file(user), "utf8")) as { version: string; reading: Reading };
    // another version may read the page differently
    return r.version === site.version && now - Date.parse(r.reading.readAt) < maxAge * 60_000 ? r.reading : undefined;
  } catch {
    return undefined;
  }
}

export function keep(user: string, reading: Reading): void {
  mkdirSync(join(ensureStateDir(stateDir(site)), "posts"), { recursive: true, mode: 0o700 });
  writePrivateJson(file(user), { version: site.version, reading });
}
