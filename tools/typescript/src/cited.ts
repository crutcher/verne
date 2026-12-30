#!/usr/bin/env bun
/**
 * Before closing an issue: what still waits on it. A refused conformance program (`unsupported.ts`) and a
 * refusal's row in the registry (`refusals.ts`) each cite the issues that would lift them, and `presubmit.sh
 * --static` fails on `main` when all of those have closed. #2661 and #2881 were closed that way (#3730).
 *
 *     bun tools/typescript/src/cited.ts N...     what cites these issues, in this checkout
 *
 * Run it before closing an issue by hand, on today's `main`, and before handing off a PR that says `Closes #N`,
 * on its branch. It says so when the checkout is behind `origin/main` (as last fetched), whose citations may differ. *
 * It exits 1 if something would cite only closed issues once these are closed: move the program or drop the
 * site if it is lifted, else cite the open issue that would lift it, and close the issue after that has
 * landed. A citation beside an issue that stays open is listed and is no reason to wait. It exits 0 if
 * nothing is in the way, and 2 on a usage error, or if GitHub can't be asked for the other issues' states.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/toolkit.ts";
import { parseRegistry, REGISTRY } from "./refusals.ts";
import { behindBase, DIR, programs, states } from "./unsupported.ts";

/** Something that cites issues: where it is, and which. */
export interface Citation { at: string; issues: number[] }

/** The citations in this checkout. */
export function citations(): Citation[] {
  const rows = parseRegistry(readFileSync(join(ROOT, REGISTRY), "utf8")).codes;
  return [
    ...[...programs()].map(([f, ns]) => ({ at: `${DIR}/${f}`, issues: ns ?? [] })),
    ...rows.map((c) => ({ at: `${REGISTRY}: R${c.code} (${c.name})`, issues: c.issues })),
  ];
}

/** Those that cite one of `closing`: `left` would have no open issue, `held` has another. An issue whose
 * state isn't known counts as open, as the two checks count it. */
export function split(all: Citation[], closing: number[], state: Map<number, string>): { left: Citation[]; held: Citation[] } {
  const cites = all.filter((c) => c.issues.some((n) => closing.includes(n)));
  const shut = (n: number) => closing.includes(n) || state.get(n) === "CLOSED";
  return { left: cites.filter((c) => c.issues.every(shut)), held: cites.filter((c) => !c.issues.every(shut)) };
}

export function main(args: string[], all = citations, ask = states, out: (s: string) => void = console.log, behind = behindBase): number {
  const closing = args.map((a) => Number(/^#?([1-9]\d*)$/.exec(a)?.[1]));
  if (closing.length === 0 || closing.some(Number.isNaN)) {
    out("usage: bun tools/typescript/src/cited.ts N...   (the issues to close)");
    return 2;
  }
  if (behind() !== null) out("cited: this checkout is behind origin/main, whose citations may differ: rebase for a sure answer");
  const cs = all();
  const others = [...new Set(split(cs, closing, new Map()).held.flatMap((c) => c.issues))].filter((n) => !closing.includes(n));
  const st = ask(others);
  if (st === null) { out("cited: GitHub can't be asked for the states of the other issues that are cited"); return 2; }
  const { left, held } = split(cs, closing, st);
  const show = (c: Citation) => `${c.at}: ${c.issues.map((n) => `#${n}`).join(", ")}`;
  for (const c of held) out(`also cites an open issue: ${show(c)}`);
  for (const c of left) out(`would cite only closed issues: ${show(c)}`);
  const names = closing.map((n) => `#${n}`).join(", ");
  out(left.length > 0 ? `${left.length} left without an open issue if ${names} closed: re-cite or lift them first` : `nothing waits on ${names} alone`);
  return left.length > 0 ? 1 : 0;
}

if (import.meta.main) process.exit(main(process.argv.slice(2)));
