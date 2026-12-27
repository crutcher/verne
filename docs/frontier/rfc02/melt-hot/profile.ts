// Charge the active frame before each step, including dispatch, host
// replies and returns. Save the owner and entry bits for graph replay.
import { strict as assert } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import type { Graph } from "../reopen/graph";
import { ctors, dirOf, loadIndex, page, type Index } from "./record";

export type Loop = { head: number; latch: number; moves: number; back: number };
export type Method = {
  name: string; method: boolean; moves: number; entries: number; calls: number; host: number; loops: Loop[];
};
export type Profile = Index & { methods: Method[]; edges: [number, number, number][] };
export function profileOf(id: string): Profile {
  return JSON.parse(readFileSync(dirOf(id) + "/profile.json", "utf8"));
}
export function owners(id: string) {
  const buf = readFileSync(dirOf(id) + "/owners");
  return new Uint32Array(buf.buffer, buf.byteOffset, buf.length / 4);
}

function headers(id: string) {
  const labels = new Map<string, string>();
  const source = readFileSync(dirOf(id) + "/src/InputImage.antt", "utf8");
  for (const part of source.split("\n\n")) {
    if (!part.includes("body = some")) continue;
    let name = part.match(/^-- (.+)\nabbrev \S+ : S.Method$/m)?.[1];
    const key = part.match(/object = start (\d+);/)?.[1];
    assert(name && key && !labels.has(key), "missing or duplicate method");
    name = name.replace(/ \/[^ ]*\//g, " ");
    // A different wrapper is made for each file.
    labels.set(key, / @ Main /.test(name) ? id + " " + name : name);
  }
  return labels;
}

// Group backward branches by target. The range ends at the last latch.
// Nested and overlapping intervals are reported separately.
function loopsOf(g: Graph, body: number) {
  const loops = new Map<number, Loop>();
  let pc = 0;
  for (const stmt of g.items(g.get(body, "code"))) {
    pc++;
    const index = g.tag(stmt) === "goto" ? 0 : g.tag(stmt) === "gotoifnot" ? 1 : -1;
    if (index < 0) continue;
    const head = g.num(g.get(stmt, index));
    if (head <= pc) loops.set(head, { head, latch: pc, moves: 0, back: 0 });
  }
  return [...loops.values()];
}

function profile(id: string): Profile {
  const labels = headers(id);
  const index = loadIndex(id), names = ctors(id);
  const keys = new Map<string, number>(), methods: Method[] = [];
  const edges = new Map<string, [number, number, number]>();
  const owners = new Uint32Array(index.moves);
  const thunks = new Map<string, number>();
  let ordinal = 0, tick = 0, prev = -1, last = 0, depth = 0, current = "";
  function intern(name: string, method: boolean, loops: () => Loop[]) {
    let key = keys.get(name);
    if (key === undefined) {
      key = methods.length;
      keys.set(name, key);
      methods.push({ name, method, loops: loops(), moves: 0, host: 0, calls: 0, entries: 0 });
    }
    return key;
  }
  const driver = intern("[no frame]", false, () => []);
  for (let i = 0; i < index.pages; i++) {
    const g = page(id, i, names);
    const byBody = new Map<number, number>();
    for (let j = 0; j < g.moves; j++) {
      const state = g.get(g.roots[j], "state");
      const thread = g.get(g.get(state, "threads"), 0);
      const taskId = g.ref(g.get(thread, "runs"));
      let task = 0;
      for (const pair of g.items(g.get(state, "tasks"))) {
        if (g.ref(g.get(pair, 0)) === taskId) { task = g.get(pair, 1); break; }
      }
      assert(task);
      const host = g.tag(g.get(task, "doing")) === "waiting";
      let frames = g.get(task, "stack"), height = 0, pc = 0, key = driver;
      while (g.arity(frames)) {
        if (++height === 1) {
          const top = g.get(frames, 0), body = g.get(top, "body");
          pc = g.num(g.get(top, "pc"));
          if (!byBody.has(body)) {
            const m = g.get(top, "method");
            const ref = g.arity(m) ? g.ref(g.get(m, 0)) : "";
            const name = g.text(g.get(body, "name"));
            const position = taskId + "/" + g.list(g.get(task, "stack")).length;
            if (!ref && (g.list(g.get(task, "stack")).length > depth && pc === 1 || !thunks.has(position)))
              thunks.set(position, ++ordinal);
            const label = ref ? labels.get(ref) ?? id + " " + name + " #" + ref
              : id + " [top level] " + name + " #" + thunks.get(position);
            byBody.set(body, intern(label, !!ref, () => loopsOf(g, body)));
          }
          key = byBody.get(body)!;
        }
        frames = g.get(frames, 1);
      }
      const row = methods[key];
      row.moves++;
      if (host) row.host++;
      const entry = current === taskId && height > depth && pc === 1;
      if (entry) {
        row.entries++;
        if (prev >= 0) {
          methods[prev].calls++;
          const link = prev + "/" + key;
          if (!edges.has(link)) edges.set(link, [prev, key, 0]);
          edges.get(link)![2]++;
        }
      }
      for (const loop of row.loops) {
        if (pc >= loop.head && pc <= loop.latch) loop.moves++;
        if (pc === loop.head && key === prev && height === depth && current === taskId &&
            last >= loop.head && last <= loop.latch) loop.back++;
      }
      owners[tick++] = 4 * key + 2 * Number(host) + Number(entry);
      last = pc;
      prev = key;
      depth = height;
      current = taskId;
    }
  }
  assert.equal(tick, index.moves);
  assert.equal(methods.reduce((n, m) => n + m.host, 0), index.requests);
  const result = { ...index, methods, edges: [...edges.values()] };
  writeFileSync(dirOf(id) + "/owners", owners);
  writeFileSync(dirOf(id) + "/profile.json", JSON.stringify(result));
  return result;
}

if (import.meta.main) {
  const result = profile(process.argv[3]);
  console.log(JSON.stringify(result));
}
