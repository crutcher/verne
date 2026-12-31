#!/usr/bin/env bun
/**
 * Compare the peak memory of local proofs with their reservations (#3451).
 *
 *     bazel build --execution_log_json_file=build/actions.json //crates/verne/eval
 *     bazel aquery 'mnemonic("RattleTheorem", //crates/verne/eval:all)' > build/actions.txt
 *     bun tools/typescript/src/proof_memory.ts build/actions.json [build/actions.txt]
 *
 * An execution log has one JSON object after another, with no separator.
 * A query names both test actions alike. Join on the output file instead.
 */
import { createReadStream, readFileSync } from "node:fs";
import { objectEnd } from "./proof_steps.ts";

export function reservations(query: string): Map<string, number> {
  const result = new Map<string, number>();
  for (const action of query.split(/^action /m)) {
    const path = /^  Outputs: \[([^,\]]+theorem)[,\]]/m.exec(action)?.[1];
    const mb = /^  ExecutionInfo: .*resources:memory:(\d+)/m.exec(action)?.[1];
    if (path && mb) result.set(path, Number(mb));
  }
  return result;
}

type Action = {
  mnemonic: string;
  commandArgs: string[];
  cacheHit?: boolean;
  exitCode?: number;
  status?: string;
  metrics?: { measuredMemoryPeakBytes?: string };
};

// A full log can be much larger than a single action.
async function* actions(chunks: AsyncIterable<string>): AsyncGenerator<Action> {
  let rest = "";
  for await (const chunk of chunks) {
    rest = (rest + chunk).trimStart();
    while (rest) {
      if (!rest.startsWith("{")) throw new Error("expected a Bazel JSON execution log");
      const end = objectEnd(rest, 0);
      if (end < 0) break;
      yield JSON.parse(rest.slice(0, end));
      rest = rest.slice(end).trimStart();
    }
  }
  if (rest) throw new Error("incomplete Bazel action at end of log");
}

export async function report(chunks: AsyncIterable<string>, reserved = new Map<string, number>()): Promise<string[]> {
  const rows = [];
  let cached = 0, unknown = 0;
  for await (const a of actions(chunks)) {
    if (a.mnemonic !== "RattleTheorem") continue;
    if (a.cacheHit) { cached++; continue; }
    const args = a.commandArgs;
    const value = (key: string) => args.includes(key) ? args[args.indexOf(key) + 1] : undefined;
    const path = value("--output");
    const peak = Number(a.metrics?.measuredMemoryPeakBytes) / (1024 * 1024);
    if (!path || !(peak > 0) || a.exitCode || a.status) { unknown++; continue; }
    const mb = reserved.get(path);
    const flag = mb && Math.abs(mb - peak) > peak / 5 ? "review" : "";
    rows.push({ peak, line: [Math.ceil(peak), mb ?? "-", value("--threads") ?? "-", path, flag].join("\t").trimEnd() });
  }
  rows.sort((a, b) => b.peak - a.peak);
  return ["Peak MiB\tReserved\tThreads\tTheorem", ...rows.map(r => r.line),
    `# ${rows.length} measured, ${cached} cached, ${unknown} failed or unmeasured`];
}

if (import.meta.main) {
  const [log, query, extra] = process.argv.slice(2);
  if (!log || extra) {
    console.error("usage: bun tools/typescript/src/proof_memory.ts EXECUTION_LOG.json [AQUERY.txt]");
    process.exit(2);
  }
  const stream = createReadStream(log, { encoding: "utf8", highWaterMark: 1024 * 1024 });
  const sizes = query ? reservations(readFileSync(query, "utf8")) : undefined;
  console.log((await report(stream, sizes)).join("\n"));
}
