// Warm once, then alternate the two binaries. They time their own loops.
// Report gross costs. The control shows the scale of the loop and barriers.
import { resolve } from "node:path";

const bin = resolve(import.meta.dir, "../../../../../bazel-bin/docs/frontier/rfc02");
const reference = bin + "/emit/bench/bench";
const check = bin + "/redefine/bench/bench";
const expected = new Map<string, number>([
    ["control", 1], ["before", 1], ["replaced", 0], ["reused", 1],
    ["special", 0], ["short", 0], ["row", 220],
]);
const times = new Map<string, number[]>();

function rows(binary: string): string[][] {
    const result = Bun.spawnSync([binary], { stderr: "inherit" });
    if (!result.success) throw new Error("Failed to time " + binary);
    return result.stdout.toString().trimEnd().split("\n").map(line => line.split("\t"));
}

function record(trial: number, name: string, calls: number, ns: number, answer: number) {
    if (!Number.isSafeInteger(ns) || ns < 1) throw new Error("Invalid duration for " + name);
    console.log([trial, name, calls, ns, answer].join("\t"));
    if (trial === 0) return;
    if (!times.has(name)) times.set(name, []);
    times.get(name)!.push(ns / calls);
}

function guard(trial: number) {
    const todo = new Map(expected);
    for (const line of rows(check)) {
        const [name, calls, elapsed, answer, sum] = line;
        if (line.length !== 5 || !todo.has(name) || calls !== "1000000" ||
            answer !== String(todo.get(name)) || sum !== String(Number(calls) * Number(answer))) {
            throw new Error("Unexpected guard sample " + line);
        }
        todo.delete(name);
        record(trial, name, Number(calls), Number(elapsed), Number(answer));
    }
    if (todo.size) throw new Error("Missing guard samples");
}

function emit(trial: number) {
    // emit/bench/measure.ts checks these counts for twice(2048).
    const twice = rows(reference).filter(line => line[1] === "twice");
    const [engine, , calls, elapsed, moves, word] = twice[0] ?? [];
    if (twice.length !== 1 || twice[0].length !== 6 || engine !== "emit" ||
        calls !== "128" || moves !== "98343" || word !== "4196352") {
        throw new Error("Missing or malformed emit sample");
    }
    record(trial, "emit_twice", Number(calls), Number(elapsed), Number(word));
}

console.log("trial\tcase\tcalls\ttotal_ns\tanswer");
for (let trial = 0; trial <= 41; trial++) {
    for (const sample of trial % 2 ? [emit, guard] : [guard, emit]) sample(trial);
}
console.error("nanoseconds per call\tQ1\tmedian\tQ3");
for (const [name, samples] of times) {
    if (samples.length !== 41) throw new Error("Incomplete trials");
    samples.sort((a, b) => a - b);
    console.error([name, ...[10, 20, 30].map(i => samples[i].toFixed(3))].join("\t"));
}
