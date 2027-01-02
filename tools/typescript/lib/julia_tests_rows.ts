/**
 * The results of a count of Julia's tests (`julia_tests.ts`), kept as they come, so that a count that is
 * stopped loses nothing and a count can be made in parts.
 *
 * A **rows file** is a line of JSON (`Head`: what was counted, with what), then a line for each test as soon as
 * it has its verdict: `N ID VERDICT HASH MS DETAIL`, tab-separated, N the test's place in the whole count and MS
 * how long Verne ran. A last line with no newline is one that was cut off while it was written: it is dropped,
 * and its test runs again. Rows are in the order the results came.
 *
 * A **part** `k/n` holds the tests whose id hashes to it (`inPart`), so each part has tests of every file, and
 * about the same number of them. `joinRows` puts parts together and says what is missing.
 */
import { createHash } from "node:crypto";
import { appendFileSync, closeSync, existsSync, openSync, readFileSync, renameSync, truncateSync, writeFileSync } from "node:fs";
import { Exit } from "./toolkit.ts";

/** What a rows file counts. Two files with the same `key` and `total` are of the same count. */
export interface Head {
  /** Which Verne, which Julia, which programs, and the limit for each: results are only ever put together under one key. */
  key: string;
  /** How many tests the whole count has. */
  total: number;
  /** The part, `[k, n]`, `[1, 1]` for the whole. */
  part: [number, number];
  /** The test files counted. */
  files: string[];
}

/** A test's result, before the known differences are applied. */
export interface Row {
  /** Its place in the whole count, from 0. */
  n: number;
  id: string;
  verdict: string;
  hash: string;
  ms: number;
  detail: string;
}

/** `k/n` read: `1 <= k <= n`. */
export function parsePart(text: string): [number, number] {
  const m = /^(\d+)\/(\d+)$/.exec(text);
  const k = Number(m?.[1] ?? 0);
  const n = Number(m?.[2] ?? 0);
  if (k < 1 || k > n) throw new Exit(`--part ${text}: a part is k/n, with k from 1 to n`, 2);
  return [k, n];
}

/** Whether the test `id` is in part `k` of `n`: by a hash of its id, so that no part is one file's tests. */
export const inPart = (id: string, [k, n]: [number, number]): boolean => createHash("sha256").update(id).digest().readUIntBE(0, 6) % n === k - 1;

export const formatRow = (r: Row): string => `${r.n}\t${r.id}\t${r.verdict}\t${r.hash}\t${r.ms}\t${r.detail.replace(/[\n\r]/g, " ")}\n`;

/** A rows file's text, and how many of its bytes are whole lines. */
export function parseRows(data: Buffer): { head?: Head; rows: Row[]; whole: number } {
  const whole = data.lastIndexOf(10) + 1;
  const lines = data.subarray(0, whole).toString("utf8").split("\n").slice(0, -1);
  let head: Head | undefined;
  try {
    head = JSON.parse(lines[0] ?? "") as Head;
  } catch {
    return { rows: [], whole };
  }
  const rows = lines.slice(1).map((l) => {
    const [n = "", id = "", verdict = "", hash = "", ms = "", ...detail] = l.split("\t");
    return { n: Number(n), id, verdict, hash, ms: Number(ms), detail: detail.join("\t") };
  });
  return { head, rows, whole };
}

const sameCount = (a: Head, b: Head) => a.key === b.key && a.total === b.total;

/**
 * Opens `path` for a count `head` of `wanted` tests (their places): the rows it holds already if it is the same
 * count, stopped before its end, and `add` to append one. A file of another count, or of one that is complete, is
 * kept beside it as `PATH.old`, and the count starts anew.
 */
export function openRows(path: string, head: Head, wanted: Set<number>): { rows: Row[]; add: (r: Row) => void; kept?: string } {
  let rows: Row[] = [];
  let kept: string | undefined;
  if (existsSync(path)) {
    const held = parseRows(readFileSync(path));
    const same = held.head !== undefined && sameCount(held.head, head) && held.head.part.join("/") === head.part.join("/");
    const had = new Set(held.rows.map((r) => r.n));
    if (same && [...wanted].some((n) => !had.has(n))) {
      truncateSync(path, held.whole);
      rows = held.rows;
    } else if (held.rows.length > 0) {
      kept = `${path}.old`;
      renameSync(path, kept);
    }
  }
  if (rows.length === 0) writeFileSync(path, `${JSON.stringify(head)}\n`);
  closeSync(openSync(path, "a"));
  return { rows, add: (r) => appendFileSync(path, formatRow(r)), ...(kept === undefined ? {} : { kept }) };
}

/** Rows files of one count put together, in the count's order; `missing` counts the tests that none holds. */
export function joinRows(files: { path: string; data: Buffer }[]): { head: Head; rows: Row[]; missing: number } {
  let head: Head | undefined;
  const all = new Map<number, Row>();
  for (const { path, data } of files) {
    const held = parseRows(data);
    if (held.head === undefined) throw new Exit(`error: ${path} isn't a rows file of julia_tests.ts`, 2);
    if (head !== undefined && !sameCount(head, held.head)) throw new Exit(`error: ${path} is of another count (another Verne, Julia, limit or set of tests) than ${files[0]?.path}`, 2);
    head ??= held.head;
    for (const r of held.rows) all.set(r.n, r);
  }
  if (head === undefined) throw new Exit("error: no rows file to join", 2);
  return { head: { ...head, part: [1, 1] }, rows: [...all.values()].sort((a, b) => a.n - b.n), missing: head.total - all.size };
}

/** How far a count is: what is done of all, the rate since this start, and the time the rest takes at that rate. */
export function progressLine(done: number, all: number, since: number, seconds: number, verdicts: Map<string, number>): string {
  const rate = since / Math.max(seconds, 0.001);
  const left = rate > 0 ? Math.ceil((all - done) / rate / 60) : undefined;
  const counts = [...verdicts].sort((a, b) => b[1] - a[1]).map(([v, n]) => `${n} ${v}`).join(", ");
  return `${done} of ${all} (${((100 * done) / Math.max(all, 1)).toFixed(1)}%), ${rate.toFixed(1)} a second, ${left === undefined ? "no estimate yet" : `about ${left} min left`}: ${counts}`;
}
