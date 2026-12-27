#!/usr/bin/env bun
/**
 * Who answered each call of a function of Base, for programs that `verne` runs: Julia's own source, a
 * stand-in (a hand-written version of a function that rc1 writes in Julia) or a primitive.
 *
 *     bun docs/frontier/verified-base/routes.ts --lab BINARY [--out FILE] DIR|FILE ...
 *
 * BINARY is this branch's `verne_unproved`, whose evaluator says on stderr who answered
 * (`crates/verne/eval/src/lab.rt`). The class of a host answer is `builtins_audit.tsv`'s. Both
 * evaluators run, and the table says whether their traces are the same.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { programs } from "./answers.ts";

const ROOT = resolve(import.meta.dir, "../../..");
export const classes = new Map(
  readFileSync(join(ROOT, "crates/verne/eval/builtins_audit.tsv"), "utf8").trim().split("\n").slice(1).map((l) => l.split("\t")).map((c) => [c[1]!, c[2]!] as const),
);

export type Step = { who: string; name: string; k: number };

/** The trace of a run, from where the prelude ended. */
export function trace(lab: string, root: string, file: string, env: Record<string, string> = {}): { steps: Step[]; prelude: string; out: string; err: string } {
  const r = spawnSync(lab, [`--${root}`, file], { encoding: "utf8", timeout: 60_000, maxBuffer: 1 << 28, env: { ...process.env, VERNE_LAB_TRACE: "1", ...env } });
  const lines = r.stderr.split("\n");
  const at = lines.findIndex((l) => l.startsWith("@lab prelude-"));
  const steps = lines.slice(at + 1).filter((l) => l.startsWith("@lab ")).map((l) => l.split(" ")).map((w) => ({ who: w[1]!, name: w.slice(2, -1).join(" "), k: Number(w.at(-1)) }));
  return { steps, prelude: lines[at] ?? "", out: r.stdout, err: lines.filter((l) => !l.startsWith("@lab ")).join("\n") };
}

const tally = (names: string[]): string => {
  const n = new Map<string, number>();
  for (const x of names) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort(([a], [b]) => (a < b ? -1 : 1)).map(([x, k]) => (k === 1 ? x : `${x} (${k})`)).join(", ");
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const paths: string[] = [];
  let lab = "";
  let out = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--lab") lab = args[++i]!;
    else if (args[i] === "--out") out = args[++i]!;
    else paths.push(args[i]!);
  }
  const rows = ["program\tJulia's source\tstand-ins\tprimitives\tboth evaluators"];
  for (const file of programs(paths)) {
    const r = trace(lab, "recursion", file);
    const m = trace(lab, "machine", file);
    const base = Number(r.prelude.split(" ").at(-1));
    const of = (p: (s: Step) => boolean) => tally(r.steps.filter(p).map((s) => s.name));
    const host = (c: string) => (s: Step) => s.who.startsWith("host") && (classes.get(s.name) ?? "?") === c;
    rows.push([basename(file, ".jl"), of((s) => s.who === "source" && s.k < base), of(host("stand-in")), of(host("primitive")), JSON.stringify(r) === JSON.stringify(m) ? "same" : "differ"].join("\t"));
  }
  const text = rows.join("\n") + "\n";
  if (out) writeFileSync(out, text);
  process.stdout.write(text);
}
