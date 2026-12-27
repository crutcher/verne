// One million calls inside each measurement. Rotate the methods and
// reverse the stage order on alternate rounds. Only one clock runs at once.
import { strict as assert } from "node:assert";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const dir = process.env.EVAL_WORK!;
const methods: { index: number; name: string }[] = JSON.parse(readFileSync(dir + "/native.json", "utf8"));
const count = 1_000_000;
const rounds = Number(process.env.ROUNDS ?? 15);
const load = () => Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]);
const file = dir + "/batches.jsonl";
const native = ["floor", "find", "guard", "word", "save", "full", "cached", "compact", "shaped", "answer", "last"];
const stages = [...native, "O1", "O2"];

async function julia(level: string) {
  const p = Bun.spawn([process.env.JULIA!, "-" + level, "--startup-file=no", "--threads=1",
    import.meta.dir + "/bench.jl", dir + "/" + level], { stdin: "pipe", stdout: "pipe", stderr: "inherit" });
  const reader = p.stdout.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  async function read() {
    while (!buffer.includes("\n")) {
      const { done, value } = await reader.read();
      assert(!done, "Julia process stopped early");
      buffer += decoder.decode(value);
    }
    const n = buffer.indexOf("\n"), line = buffer.slice(0, n);
    buffer = buffer.slice(n + 1);
    return line;
  }
  assert.equal(await read(), "ready");
  return {
    async measure(name: string) {
      p.stdin.write(name + " " + count + "\n");
      await p.stdin.flush();
      return read();
    },
    async close() { p.stdin.end(); assert.equal(await p.exited, 0); },
  };
}

const engines = new Map<string, Awaited<ReturnType<typeof julia>>>();
const sums = new Map<number, string>();
writeFileSync(file, "");
try {
  for (const level of ["O1", "O2"]) engines.set(level, await julia(level));
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < methods.length; i++) {
      const { index, name } = methods[(i + 7 * round) % methods.length];
      const order = round % 2 ? stages.slice().reverse() : stages;
      for (const stage of order) {
        const mode = native.indexOf(stage), engine = engines.get(stage);
        const start = load();
        let line: string;
        if (engine) line = await engine.measure(name);
        else {
          const r = Bun.spawnSync([dir + "/calls", "time", dir + "/book-" + index, String(mode), String(count)],
            { stderr: "inherit" });
          assert(r.success);
          line = r.stdout.toString().trim();
        }
        const finish = load();
        const [elapsed, sum] = line.split(" ");
        assert(Number(elapsed) > 0 && /^\d+$/.test(sum));
        if (engine || mode >= 3) {
          if (!sums.has(index)) sums.set(index, sum);
          assert.equal(sum, sums.get(index), "checksum " + name + " " + stage + " " + sum);
        }
        const row = { index, name, round, stage, count, elapsed: Number(elapsed), sum, start, finish };
        appendFileSync(file, JSON.stringify(row) + "\n");
      }
    }
    console.log("round", round + 1, "load", load());
  }
} finally {
  for (const engine of engines.values()) await engine.close();
}
