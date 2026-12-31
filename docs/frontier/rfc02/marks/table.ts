// The table of every mark in Base that Julia's compiler believes without a check.
//
//   bun table.ts [--julia BIN] [--base FOLDER] [--out FOLDER] [--run]
//
// text.jl reads the marks from the sources, image.jl reads the promises from the methods that the
// running Julia has loaded. They are joined here, and every difference is printed. VERDICTS.tsv
// holds what was found out by proof or by program. A verdict applies only while the definition's
// text is the one it was found for; `--run` runs the programs of the refuted rows again.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { homedir } from "node:os";

const here = import.meta.dir;
const args = process.argv.slice(2);
const option = (name: string, other: string) => {
    const i = args.indexOf(name);
    return i < 0 ? other : args[i + 1] ?? other;
};
const julia = option("--julia", join(homedir(), ".local/opt/julia-1.14.0-rc2/bin/julia"));
const run = (script: string, ...rest: string[]): string => {
    const p = Bun.spawnSync([julia, "--startup-file=no", script, ...rest], { stderr: "pipe" });
    if (p.exitCode !== 0) throw Error(`${script}: ${p.stderr.toString().slice(0, 2000)}`);
    return p.stdout.toString();
};
const version = Bun.spawnSync([julia, "--startup-file=no", "-e", "print(VERSION)"]).stdout.toString();
const base = option("--base", join(dirname(dirname(julia)), "share/julia/base"));
const out = option("--out", join(here, "out", version));

const EFFECTS = ["consistent", "effect_free", "nothrow", "terminates_globally", "terminates_locally", "notaskstate",
    "inaccessiblememonly", "noub", "noub_if_noinbounds", "consistent_overlay", "nortcall"];
const promise = (bits: number) => EFFECTS.filter((_, i) => bits >> i & 1);
/** The shortest names for the bits, in Julia's own words. */
function words(bits: number): string {
    const has = (...names: string[]) => names.every(n => promise(bits).includes(n));
    if (EFFECTS.every(e => ["terminates_locally", "noub_if_noinbounds", "consistent_overlay"].includes(e) || has(e))) return "total";
    const parts: string[] = []; const said = new Set<string>();
    const say = (word: string, ...names: string[]) => { if (has(...names)) { parts.push(word); names.forEach(n => said.add(n)); } };
    say("foldable", "consistent", "effect_free", "terminates_globally", "noub", "nortcall");
    say("removable", "effect_free", "nothrow", "terminates_globally");
    if (has("terminates_globally")) said.add("terminates_locally");
    promise(bits).filter(e => !said.has(e)).forEach(e => parts.push(e));
    return parts.join(" ");
}

interface Text { file: string; lines: number[]; first: number; last: number; kind: string; name: string; types: string;
    bits: number; marks: string; template: boolean; c: string; what: string; hash: string }
interface Image { file: string; line: number; kind: string; name: string; sig: string; bits: number; takes: string }
const cells = (text: string) => text.split("\n").filter(l => l !== "").map(l => l.split("\t"));
const texts: Text[] = cells(run(join(here, "text.jl"), base)).map(c => ({
    file: c[0], lines: c[1].split(",").map(Number), first: +c[2], last: +c[3], kind: c[4], name: c[5], types: c[6],
    bits: +c[7], marks: c[8], template: c[9] === "true", c: c[10], what: c[11],
    hash: createHash("sha256").update(c[12]).digest("hex").slice(0, 10) }));
const images: Image[] = cells(run(join(here, "image.jl"))).map(c => ({
    file: c[0], line: +c[1], kind: c[2], name: c[3], sig: c[4], bits: +c[5], takes: c[6] }));

// A third count, by the letters alone: lines of code that contain a mark.
const forms = new Set(texts.flatMap(t => t.marks.split(" + ").map(m => m.split(" ")[0]).filter(m => m.startsWith("@"))));
const inText = texts.flatMap(t => t.marks.split(" + ")).filter(m => m.startsWith("@")).length;

// Join: a promise in the image belongs to the innermost marked definition around its line.
const found = new Map<Text, Image[]>(texts.map(t => [t, []]));
const lost: Image[] = [];
for (const i of images) {
    const near = texts.filter(t => t.file === i.file && t.kind === i.kind && t.bits === i.bits && t.first - 1 <= i.line && i.line <= t.last)
        .sort((a, b) => (a.last - a.first) - (b.last - b.first) || +(i.line < a.first) - +(i.line < b.first) || Math.abs(a.lines[0] - i.line) - Math.abs(b.lines[0] - i.line));
    // two marks of a kind in one definition: the last that starts at or before the line
    const same = near.filter(t => t.first === near[0].first && t.last === near[0].last).sort((a, b) => a.lines[0] - b.lines[0]);
    const pick = same.length > 1 ? same.filter(t => t.lines[0] <= i.line).at(-1) ?? same[0] : near[0];
    pick ? found.get(pick)!.push(i) : lost.push(i);
}

const order = ["fixed", "own", "Type", "Any"];
interface Verdict { state: string; by: string; note: string; hash: string; predicted: string }
const verdicts = new Map<string, Verdict>();
const key = (file: string, name: string, types: string, kind: string, nth: number) => [file, name, types, kind, nth].join("|");
if (existsSync(join(here, "VERDICTS.tsv"))) {
    for (const c of cells(await Bun.file(join(here, "VERDICTS.tsv")).text()).slice(1))
        verdicts.set(key(c[0], c[1], c[2], c[3], +c[4]), { hash: c[5], state: c[6], predicted: c[7], by: c[8], note: c[9] ?? "" });
}
// For which arguments a promise holds, and what that rests on. Like a verdict, only for the text it was found for.
interface Holds { hash: string; when: string; by: string }
const holds = new Map<string, Holds>();
for (const c of cells(await Bun.file(join(here, "HOLDS.tsv")).text()).slice(1))
    holds.set(key(c[0], c[1], c[2], c[3], +c[4]), { hash: c[5], when: c[7], by: [c[8], c[9]].filter(Boolean).join(": ") });
const nth = new Map<string, number>();
const used = new Set<string>();
const header = ["file", "line", "function", "types", "on", "promise", "takes", "C", "methods", "state", "by", "note", "predicted", "text", "marks", "holds when", "rests on"];
const rows = texts.map(t => {
    const k0 = key(t.file, t.name, t.types, t.kind, 0); const n = (nth.get(k0) ?? 0) + 1; nth.set(k0, n);
    const k = key(t.file, t.name, t.types, t.kind, n); const v = verdicts.get(k); used.add(k);
    const own = found.get(t)!;
    const takes = own.length ? order[Math.max(...own.map(i => order.indexOf(i.takes)))] : "?";
    const stale = v !== undefined && v.hash !== t.hash;
    const state = v && !stale ? v.state : t.c === "only" ? "C" : "open";
    const note = stale ? `the text changed; before: ${v!.state}` : v?.note ?? "";
    const h = holds.get(k); const fresh = h?.hash === t.hash;
    return [t.file, t.lines.join(","), t.name, t.types, t.kind, words(t.bits), takes, t.c, own.length, state, v && !stale ? v.by : "", note,
        v?.predicted ?? "", t.hash, t.marks, fresh ? h!.when : "", fresh ? h!.by : ""];
});
mkdirSync(out, { recursive: true });
await Bun.write(join(out, "TABLE.tsv"), [header, ...rows].map(r => r.join("\t")).join("\n") + "\n");
await Bun.write(join(out, "IMAGE.tsv"), images.map(i => [i.file, i.line, i.kind, i.name, i.sig, i.bits, i.takes].join("\t")).join("\n") + "\n");

const count = (what: (r: (string | number)[]) => string) => {
    const m = new Map<string, number>(); rows.forEach(r => m.set(what(r), (m.get(what(r)) ?? 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]).map(([a, b]) => `${b} ${a}`).join(", ");
};
const nothrow = rows.filter(r => /total|removable|nothrow/.test(String(r[5])));
console.log(`Julia ${version}, ${base}`);
console.log(`${rows.length} rows from ${inText} marks in the text (${[...forms].length} forms) and ${texts.length - texts.filter(t => t.marks.startsWith("@")).length} by hand`);
console.log(`on: ${count(r => String(r[4]))}`);
console.log(`takes: ${count(r => String(r[6]))}`);
console.log(`C: ${count(r => String(r[7]))}`);
console.log(`state: ${count(r => String(r[9]))}`);
console.log(`holds when: ${rows.filter(r => r[15] !== "").length} rows have a condition`);
console.log(`promise never to throw: ${nothrow.length}, of these with an argument Any or Type: ${nothrow.filter(r => r[6] === "Any" || r[6] === "Type").length}`);
console.log(`\nThe other way: ${images.length} promises in the image, ${images.length - lost.length} belong to a row`);
lost.forEach(i => console.log(`  in the image only: ${i.file}:${i.line} ${i.kind} ${i.name} ${promise(i.bits)} ${i.sig}`));
texts.filter(t => found.get(t)!.length === 0).forEach(t => console.log(`  in the text only: ${t.file}:${t.lines} ${t.name}${t.types}${t.template ? " (template)" : ""}`));
texts.filter(t => t.kind === "method" && found.get(t)!.length > 1)
    .forEach(t => console.log(`  ${found.get(t)!.length} methods from one mark: ${t.file}:${t.lines} ${t.name}${t.types}`));
[...verdicts.keys()].filter(k => !used.has(k)).forEach(k => console.log(`  a verdict without a row: ${k}`));
[...holds.keys()].filter(k => !used.has(k)).forEach(k => console.log(`  a condition without a row: ${k}`));

// The marks by letters: a line of code, no comment and no string, that names a form.
let letters = 0; const odd: string[] = [];
const listed = new Set(texts.flatMap(t => t.lines.map(l => `${t.file}:${l}`)));
for await (const f of new Bun.Glob("**/*.jl").scan(base)) {
    const lines = (await Bun.file(join(base, f)).text()).split("\n");
    lines.forEach((l, i) => {
        const code = l.replace(/#.*$/, "");
        if (![...forms].some(m => new RegExp(m.replace(/[.]/g, "\\.") + "\\b").test(code))) return;
        letters++;
        if (!listed.has(`${f}:${i + 1}`)) odd.push(`${f}:${i + 1}: ${l.trim().slice(0, 90)}`);
    });
}
console.log(`\nBy the letters: ${letters} lines name a form, ${odd.length} of them have no row:`);
odd.forEach(o => console.log(`  ${o}`));

if (args.includes("--run")) {
    console.log("\nPrograms of the refuted rows, compiled and with --compile=min:");
    const programs = [...new Set([...verdicts.values()].flatMap(v => v.by.match(/programs\/\w+\.jl/g) ?? []))].sort();
    for (const p of programs) {
        const go = (...flags: string[]) => {
            const r = Bun.spawnSync([julia, "--startup-file=no", ...flags, join(here, p)], { stderr: "pipe", timeout: 600000 });
            return r.stdout.toString().trim() + (r.exitCode === 0 ? "" : ` [exit ${r.exitCode}]`);
        };
        const a = go(), b = go("--compile=min");
        console.log(`${p}: ${a === b ? "THE SAME in both" : "differs"}\n  compiled: ${a.replace(/\n/g, "\n            ")}\n  min:      ${b.replace(/\n/g, "\n            ")}`);
    }
}
