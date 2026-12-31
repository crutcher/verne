#!/usr/bin/env bun
/**
 * Copies kept in step (#1114). A file that has to be a copy of another, as when a crate's own tests need
 * the helpers of its testing subcrate (a crate's tests can't depend on a crate built on it), says so in
 * its header: `//! copy-of: PATH`. Past the header (the leading comment, blank and `use` lines, which
 * may differ: each file imports from where it stands), the copy has to match its source line for line.
 *
 *     bun tools/typescript/src/copies.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const MARK = /^\s*\/\/[!/]?\s*copy-of:\s*(\S+)/m;

/** The lines past the header: leading comments, blank lines and `use` lines (which may run on). */
export function body(text: string): string[] {
  const lines = text.split("\n");
  let i = 0;
  let inUse = false;
  for (; i < lines.length; i++) {
    const l = (lines[i] ?? "").trim();
    if (inUse) { if (l.endsWith(";")) inUse = false; continue; }
    if (l === "" || l.startsWith("//")) continue;
    if (/^(pub )?use\b/.test(l)) { if (!l.endsWith(";")) inUse = true; continue; }
    break;
  }
  return lines.slice(i);
}

/** Why `copy` isn't a copy of `source` past their headers, or null. */
export function differs(copy: string, source: string): string | null {
  const a = body(copy), b = body(source);
  const n = Math.max(a.length, b.length);
  for (let k = 0; k < n; k++) {
    if (a[k] !== b[k]) return `past the header, line ${k + 1} differs: \`${(a[k] ?? "(end)").trim().slice(0, 60)}\` against \`${(b[k] ?? "(end)").trim().slice(0, 60)}\``;
  }
  return null;
}

export function main(): number {
  const files = spawnSync("git", ["ls-files"], { encoding: "utf8" }).stdout.split("\n").filter((f) => /\.(rt|antt|ts|py|md)$/.test(f));
  let bad = 0, seen = 0;
  for (const f of files) {
    if (f.startsWith("tools/typescript/src/copies")) continue;
    const text = readFileSync(f, "utf8");
    const m = MARK.exec(text);
    if (!m) continue;
    seen++;
    const src = m[1] ?? "";
    if (!existsSync(src)) { console.log(`${f}: copy-of names ${src}, which doesn't exist`); bad++; continue; }
    const why = differs(text, readFileSync(src, "utf8"));
    if (why) { console.log(`${f}: not a copy of ${src}: ${why}`); bad++; }
  }
  if (bad === 0) console.log(`${seen} copies in step`);
  return bad === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(main());
