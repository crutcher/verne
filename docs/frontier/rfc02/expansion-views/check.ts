// Generate the predictions without consulting the Julia process.
import {strict as assert} from "node:assert";
import {mkdirSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {antt, scratch, limits, fresh, flags, rc2, execute, model, env} from "../study";
import {draw} from "./generate";

const root = import.meta.dir;
const seed = 714001;
delete env.JULIA_USE_FLISP_LOWERING;
model(root);
const programs = draw(seed, process.argv.includes("--all") ? 300 : 30);
assert.equal(new Set(programs.map(p => p.term)).size, programs.length);
const ids = programs.map((_, i) => String(i + 1).padStart(3, "0"));
const paths = programs.map((p, i) => {
    const dir = join(scratch, ids[i]);
    mkdirSync(dir);
    for (const [name, source] of p.files) writeFileSync(join(dir, name), source);
    return join(dir, "main.jl");
});

writeFileSync(join(scratch, "src/Lib.antt"), "pub mod Expansion\npub mod Draw\n");
const imports = `from std.List use List, [], ◌∷◌
from own.Expansion use Trace, predict, empty, literal, top, block, both, observe, during, expand, defineK, selectB, child, readFile, call, direct, alias, standard, replace, forward, absent, missing
`;

// The normal form is a list of event lists. Reject truncated output,
// missing rows or an unrecognized token instead of dropping one.
function decode(nf: string): string[] {
    const end = " ∷ []) ∷ ";
    const rows = nf.trim().replaceAll("own.Expansion.", "").split(end);
    assert.equal(rows.pop(), "[]");
    return rows.map(row => {
        assert(row.startsWith("("), row);
        const events = row.slice(1).split(" ∷ ");
        for (const e of events) assert.match(e, /^(see( \d+){5}|(enter|leave)( \d+){2}|(file|user) \d+|done|noInclude|noMacro)$/);
        assert.match(events.at(-1)!, /^(done|noInclude|noMacro)$/);
        return events.join(" | ");
    });
}

const expected: string[] = [];
const chunk = 75;
for (let i = 0; i < programs.length; i += chunk) {
    const batch = programs.slice(i, i + chunk).map(p => "predict " + p.term);
    const source = imports + "\npub traces : List Trace\ntraces = [ " + batch.join(",\n  ") + " ]\n";
    writeFileSync(join(scratch, "src/Draw.antt"), source);
    writeFileSync(join(scratch, ids[i] + ".antt"), source);
    const nf = execute([antt, "nf", ...limits, ...fresh, "src/Draw.antt", "traces"]);
    writeFileSync(join(scratch, ids[i] + ".nf"), nf);
    const rows = decode(nf);
    assert.equal(rows.length, batch.length);
    expected.push(...rows);
}

function save(name: string, traces: string[]) {
    assert.equal(traces.length, programs.length);
    const table = "id\troute\tevents\n" + traces.map((t, i) =>
        ids[i] + "\t" + programs[i].route + "\t" + t + "\n").join("");
    writeFileSync(join(scratch, name), table);
}

save("predictions.tsv", expected);
console.log("Saved", expected.length, "predictions for seed", seed);

// The first Julia process starts here, after the complete table is on disk.
const actual: string[] = [];
for (let i = 0; i < paths.length; i += 50) {
    const batch = paths.slice(i, i + 50);
    const output = execute([rc2, ...flags,
        join(root, "runner.jl"), ...batch],scratch,"",true);
    const rows = output.split(/^# /m);
    assert.equal(rows.shift(), "");
    assert.equal(rows.length, batch.length);
    for (const row of rows) {
        const lines = row.split("\n");
        assert.equal(lines.shift(), ids[actual.length]);
        assert.equal(lines.pop(), "");
        actual.push(lines.join(" | "));
    }
}
save("results.tsv", actual);
const misses = ids.filter((_, i) => actual[i] !== expected[i]);
console.log(programs.length, "programs,", misses.length, "misses", misses.slice(0, 12).join(" "));
assert.equal(misses.length, 0);

// Count calls that reached a marker, excluding untaken suffixes and
// Base.include calls made by the driver or directly in a macro.
const calls: Record<string, number> = {};
const totals: Record<string, number> = {};
let provider = 0, stamp = 0;
for (const [i, row] of actual.entries()) {
    const events = row.split(" | ");
    for (const e of events) {
        const [kind, , p, a, q, b] = e.split(" ");
        totals[kind] = (totals[kind] ?? 0) + 1;
        if (kind === "see") {
            if (p !== q) provider++;
            if (a !== b) stamp++;
        }
    }
    for (const [, name, route, site] of programs[i].term.matchAll(/\(call (\w+) (\w+) (\d+) /g)) {
        if (route === "absent") continue;
        if (events.includes((route === "standard" ? "file " : "user ") + site)) {
            const key = route + " " + name;
            calls[key] = (calls[key] ?? 0) + 1;
        }
    }
}
if (programs.length === 300) {
    assert.deepEqual([totals.done,totals.noMacro,totals.noInclude],[223,41,36]);
}
console.log({ totals, calls, provider, stamp });
