// Tabulate by the first reason for refusal, so a later refusal is still
// counted against the step that brought us there.
import { readFileSync } from "node:fs";
const path = process.argv[2] ?? import.meta.dir + "/table.tsv";
const [header, ...lines] = readFileSync(path, "utf8").trimEnd().split("\n");
const columns = header!.split("\t");
type Row = Record<string, string>;
const rows: Row[] = lines.map(l => Object.fromEntries(l.split("\t").map((v,i) => [columns[i]!, v])));
function counts(part: Row[], field: string) {
    const tally = new Map<string, number>();
    for (const x of part) tally.set(x[field]!, (tally.get(x[field]!) ?? 0) + 1);
    return [...tally].sort(([a,n],[b,m]) => m-n || a.localeCompare(b));
}
function summarize(part: Row[], field = "verdict") {
    return counts(part, field).map(([v,n]) => n + " " + v).join(", ");
}
function timing(part: Row[], key: string, scale = 1) {
    const times = part.filter(r => r[key]).sort((a,b) => Number(a[key]) - Number(b[key]));
    if (!times.length) return "-";
    const value = (i:number) => Number(times[i]![key]) / scale;
    const n = times.length;
    const median = (value(Math.floor((n-1)/2)) + value(Math.floor(n/2))) / 2;
    return [n, median.toFixed(2), value(n-1).toFixed(2), times[n-1]!.id].join(" ");
}
const fresh = rows.filter(x => x.before === "not wrapped");
const image = (r: Row) => r.verdict !== "not wrapped";
const kept = fresh.filter(image), old = rows.filter(x => x.before !== "not wrapped");
const isFull = (r: Row) => r.five_million === "image" || r.fifty_million === "image";
const full = kept.filter(isFull);
const silent = (r: Row) => r.prefix_trial === "prefix" && r.output_bytes === "0";
console.log("new full images", full.length, summarize(full));
for (const group of ["5M","GMP/MPFR","KeyError","module","other","all"]) {
    const part = fresh.filter(x => group === "all" || x.before_group === group);
    console.log(group, part.length, "5M", part.filter(r => r.five_million === "image").length,
        "+50M", part.filter(r => r.fifty_million === "image").length, "full outcomes", summarize(part.filter(isFull)),
        "silent stops on short traces", part.filter(silent).length,
        "wrong prefixes", part.filter(r => r.verdict === "wrong prefix").length,
        "no image", part.filter(r => !image(r)).length);
}
console.log("5M reached limit", fresh.filter(x => x.five_million === "over 5000000 steps").length);
console.log("all retries at 50M", timing(fresh, "retry_s"), timing(fresh, "retry_peak_KiB", 1024));
console.log("all prefix trials", timing(fresh, "prefix_s"), timing(fresh, "prefix_peak_KiB", 1024));
console.log("50M outcomes", counts(fresh.filter(x => x.fifty_million), "fifty_million").map(([v,n]) => n + " " + v.slice(0,65)).join(", "));
console.log("base", old.length, summarize(old), "total", rows.length, summarize(rows));
console.log("prior right changed", old.filter(x => x.before === "right" && !["right", "pending"].includes(x.verdict!)).map(x => x.id).join(","));
console.log("stops on full and short images", counts(kept.filter(r => r.verdict === "stops"), "reason").map(([v,n]) => n + " " + v).join("\n"));
console.log("refusals", counts(fresh.filter(r => !image(r)), "reason").map(([v,n]) => n + " " + v.slice(0,90)).join("\n"));
console.log("time n/median/max/id in s and MiB");
for (const [label, part, first] of [
    ["all original refusals at 5M", fresh, true],
    ["new images at 5M", kept.filter(r => r.five_million === "image"), false],
    ["new images at 50M", kept.filter(r => r.cap === "50000000"), false],
    ["silent stops on short traces", kept.filter(silent), false],
    ["new images reaching evaluator", kept, false],
    ["new full images", full, false],
    ["all images reaching evaluator", rows.filter(image), false],
] as const) {
    console.log(label, timing(part, first ? "first_export_s" : "export_s"), timing(part, first ? "first_peak_KiB" : "peak_KiB", 1024));
}
console.log("review", rows.filter(r => !["right","stops","pending","not wrapped"].includes(r.raw!)).map(r=>r.id + " " + r.raw).join(", "));
const loaded = kept.filter(x => x.setup === "yes");
console.log("new with setup", summarize(loaded));
console.log("setup stops, bytes", summarize(loaded.filter(x => x.verdict === "stops"), "output_bytes"));
console.log("setup with differing native runs", loaded.filter(x => x.same_native === "no").map(x => x.id));
console.log("setup completions", summarize(loaded.filter(x => x.verdict === "right"), "image_exception"));
console.log("new across two native runs", summarize(kept.filter(x => x.verdict === "right"), "native_status"));
for (const stage of ["new", "more", "prefix"]) {
    const part = kept.filter(x => x.part?.startsWith(stage));
    console.log(stage, summarize(part), "using setup", part.filter(x => x.setup === "yes").length);
}
for (const r of kept.filter(x => x.verdict === "too long")) {
    console.log("at 20M moves", r.id, r.at_20M_moves, r.extra_moves, r.extra_reason);
}

// Charge failures to the pass that incurred them. These wall times overlap
// across lanes, so the sum is not the elapsed time of the experiment.
for (const [key, result, accepted] of [
    ["first_export_s", "five_million", "image"],
    ["retry_s", "fifty_million", "image"],
] as const) {
    const total = fresh.reduce((t, row) => t + Number(row[key] || 0), 0);
    const n = fresh.filter(row => row[result] === accepted).length;
    console.log(result, total.toFixed(2), "export seconds for", n, "full images,", (total / n).toFixed(2), "per full image");
}
