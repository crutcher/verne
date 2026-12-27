#!/usr/bin/env bun
/**
 * Runs each program of a folder on Julia 1.14.0-rc1 and on `verne`, by the recursion and by the
 * machine, and writes one row for each program: right, wrong or refused, with the refusal's code.
 *
 *     bun docs/frontier/verified-base/answers.ts --programs DIR [DIR|FILE ...] --verne BINARY [--out FILE]
 *
 * Right: the same stdout, the same stderr byte for byte (but for Julia's stack traces) and the same exit status as Julia.
 * Text: the same stdout and exit status, but another text on stderr.
 * Refused: `verne` says that it doesn't support something (with a code `[Rnnnn]` or without one); what it wrote to stdout
 * before that must be the beginning of Julia's.
 * Wrong: everything else. Each program runs in a process of its own, 60 s at most.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "../../..");

export type Ran = { status: number | null; out: string; err: string; ms: number };
export type Verdict = { verdict: "right" | "text" | "refused" | "wrong" | "timeout"; code: string; note: string };

export function run(cmd: string[]): Ran {
  const t = performance.now();
  const r = spawnSync(cmd[0]!, cmd.slice(1), { encoding: "utf8", timeout: 60_000, maxBuffer: 1 << 26 });
  return { status: r.status, out: r.stdout, err: r.stderr, ms: performance.now() - t };
}

/** Holds what `verne` did against what Julia did. */
export function judge(julia: Ran, verne: Ran): Verdict {
  if (verne.status === null) return { verdict: "timeout", code: "", note: "" };
  const refusal = verne.err.match(/not supported by verne yet(?: \[(R\d{4})\])?/);
  const line = verne.err.split("\n").find((l) => l.includes("not supported by verne")) ?? "";
  if (refusal && !julia.err.includes(refusal[0]!)) {
    if (julia.out.startsWith(verne.out)) return { verdict: "refused", code: refusal[1] ?? "none", note: line };
    return { verdict: "wrong", code: refusal[1] ?? "none", note: "stdout differs before the refusal" };
  }
  if (julia.out !== verne.out) return { verdict: "wrong", code: "", note: "stdout" };
  if (julia.status !== verne.status) return { verdict: "wrong", code: "", note: `exit ${verne.status}, not ${julia.status}` };
  if (untraced(julia.err) !== verne.err) return { verdict: "text", code: "", note: line || (verne.err.split("\n")[0] ?? "") };
  return { verdict: "right", code: "", note: "" };
}

/** Julia's stderr without its stack traces, which `verne` never writes. */
export const untraced = (err: string): string => err.replace(/^Stacktrace:\n(?: .*\n)*/gm, "");

export const juliaCommand = (): string[] =>
  run([join(ROOT, "tools/shell/julia_probe.sh"), "--command"]).out.trim().split("\n");

export const programs = (paths: string[]): string[] =>
  paths.flatMap((p) => (statSync(p).isDirectory() ? readdirSync(p).filter((f) => f.endsWith(".jl")).sort().map((f) => join(p, f)) : [p]));

if (import.meta.main) {
  const args = process.argv.slice(2);
  const paths: string[] = [];
  let verne = "";
  let out = "";
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--verne") verne = args[++i]!;
    else if (args[i] === "--out") out = args[++i]!;
    else if (args[i] !== "--programs") paths.push(args[i]!);
  }
  const julia = juliaCommand();
  const rows = ["program\tjulia_exit\trecursion\tcode\tmachine\tcode\tnote"];
  const counts: Record<string, number> = {};
  for (const file of programs(paths)) {
    const j = run([...julia, file]);
    const r = judge(j, run([verne, "--recursion", file]));
    const m = judge(j, run([verne, "--machine", file]));
    for (const [root, v] of [["recursion", r], ["machine", m]] as const) counts[`${root} ${v.verdict}`] = (counts[`${root} ${v.verdict}`] ?? 0) + 1;
    rows.push([basename(file, ".jl"), j.status, r.verdict, r.code, m.verdict, m.code, r.note.replaceAll("\t", " ")].join("\t"));
  }
  const text = rows.join("\n") + "\n";
  if (out) writeFileSync(out, text);
  process.stdout.write(text);
  for (const k of Object.keys(counts).sort()) console.log(`${k}: ${counts[k]}`);
}
