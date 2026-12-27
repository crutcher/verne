// The baseline is melt-proved's public entry point and its wire check.
// Keep the graph in memory. Test jumps on exactly that graph.
import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { type V, type Code, field, equal } from "../melt/values";
import { stack } from "../melt/check";
import { type Type, items, types } from "../melt/entry";
import { type Block, type Body, isReg, specialise } from "../melt-proved/emit";
import { wire, parseStep } from "../melt-proved/input";
import { wide } from "./wide";

const bench = resolve(import.meta.dir, "../../../../bazel-bin/docs/frontier/rfc02/melt-proof/checker/bench/bench");
export type Compiled = ReturnType<typeof specialise>;
export type Size = { blocks: number; accepted: boolean; verdict: string; bytes: number; certificate: number };
export type Trial = { stop: string; full?: Size; cut?: Size };
export type Candidate = { trial: Trial; graph?: Pick<Compiled["made"], "blocks" | "bounded"> };

let parsed: ReturnType<typeof parseStep> | undefined;
function check(p: Compiled, reuse: boolean): Size {
  const { data, graph, certificate } = wire(p, reuse ? (parsed ??= parseStep()) : undefined);
  const result = Bun.spawnSync([bench], { stdin: Buffer.from(data) });
  const verdict = result.stdout.toString().trim();
  const accepted = result.success && verdict === "1";
  return { accepted, blocks: p.made.blocks.length, bytes: graph, certificate,
    verdict: accepted ? "yes" : !result.success ? "reader exit " + (result.signalCode || result.exitCode)
      : verdict === "0" ? "checker refused" : "unknown verdict" };
}

// Isolate the prefix that a caller could execute without any nested
// steps. Preserve the jump that pushes a callee and its destination
// premises. Remove unreachable blocks and check the smaller graph too.
export function nested(block: Block) {
  const frames = stack(block.state);
  return !isReg(frames) && frames.a.n !== 0n && !isReg(frames.b.b) && frames.b.b.a.n !== 0n;
}
export function prefix(p: Compiled): Compiled {
  const copies = new Map<Block, Block>();
  const blocks: Block[] = [];
  function copy(b: Block) {
    if (!copies.has(b)) {
      const next = { ...b, index: blocks.length };
      copies.set(b, next);
      blocks.push(next);
    }
    return copies.get(b)!;
  }
  function visit(b: Body): Body {
    switch (b.tag) {
      case "leave": return b;
      case "line": return { ...b, rest: visit(b.rest) };
      case "down": return { ...b, yes: visit(b.yes), no: visit(b.no) };
      case "jump": return { ...b, block: copy(b.block) };
    }
  }
  copy(p.made.blocks[0]);
  for (const b of blocks) b.body = nested(b) ? { tag: "leave", why: "callee" } : visit(b.body);
  return { ...p, made: { ...p.made, blocks } };
}

const typeEntries = Object.entries(types) as [Type, V][];
function original(root: Code, s: V): Compiled | string {
  const ts: Type[] = [];
  for (const t of items(field(stack(s).b.a, 8)).slice(1)) {
    const type = typeEntries.find(([, x]) => equal(x, t))?.[0];
    if (!type) {
      if (t.a.n === 7n || t.a.n === 8n) return "type as value";
      if (t.a.n === 0n) {
        const name = Number(t.b.a.n);
        if (name === 10) return "tuple";
        if (name === 28) return "string";
        if (name === 27) return "symbol";
        if (name === 29) return "module";
        if (name === 31) return "pointer";
        if (name === 32 || name === 33 || name === 35) return "storage";
        if (name >= 12 && name <= 26) return "other scalar";
      }
      return "other argument";
    }
    ts.push(type);
  }
  return specialise(root, s, ts);
}

export function candidate(root: Code, s: V, caller: boolean, repaired = false): Candidate {
  const old = original(root, s);
  const p = repaired && typeof old === "string" ? wide(root, s) : old;
  if (typeof p === "string") return { trial: { stop: p } };
  const full = check(p, repaired);
  const trial: Trial = { full, stop: full.accepted ? "" : full.verdict };
  if (caller && full.accepted) {
    trial.cut = check(prefix(p), repaired);
    assert(trial.cut.accepted, "prefix must pass too");
  }
  const { blocks, bounded } = p.made;
  return { trial, graph: full.accepted ? { blocks, bounded } : undefined };
}
