import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { args, fun, imageName, job, mod, specialize, windowed } from "./input";
import { compact, compactCounts, fail, operators, parse, type T } from "./terms";

const here = import.meta.dir, src = here + "/src/", file = src + mod + ".antt";
const antt = process.env.ANTT ?? process.env.HOME + "/.local/share/rattle-toolchains/3237c149/antt";
const uses = (code: string) => { const body = code.replace(/--.*$/gm, "");
  const has = (n: string) => new RegExp(`(^|[\\s(\\[])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[\\s)\\],.])`, "m").test(body);
  const arrayImports: [string, string[]][] = windowed ? [
    ["unknown.Arrays", ["tuple", "get_word", "storing", "bounds_error", "scalar_error"]],
    ["unknown.LotWindow", ["Vec", "Has", "Tracks", "set_word", "point", "fetch", "save", "assigned"]],
    ["unknown.Windows", ["size_is", "mem_is", "slot", "offset"]],
  ] : [["unknown.Arrays", ["Vec", "Has", "Tracks", "Link", "source", "size_is", "mem_is", "tuple", "get_word", "set_word", "point", "fetch", "save", "storing", "bounds_error", "scalar_error"]]];
  const all: [string, string[]][] = [
    ["Prim.Native.Nat", ["bit_and", "bit_or", "bit_xor", "log2", "min", "suc", "zero", "ℕ"]], ["Prim.Native.Nat", ["◌%◌", "◌*◌", "◌+◌", "◌-◌", "◌/◌", "◌^◌"]], ["native.Bool", ["eqb", "leb", "ltb"]], ["std.Bool", ["Bool", "cond", "false", "true"]],
    ["julia.Bits", job.compact ? [] : ["low_zeros", "high_zeros"]],
    ["std.List", ["List", "[]", "◌∷◌", "reverse"]], ["std.Option", ["Option", "none", "some"]], ["std.Path", ["ap", "refl", "sym", "◌∙◌", "◌≡◌"]], ["julia.Bits", ["lifted"]],
    ["julia.Calls", ["Next"]], ["julia.State", ["Ref", "Obj", "Map", "more", "typ", "ref", "Cell", "Frame", "State", "Val", "bits", "empty", "named", "struct"]], ["julia.Verbs", ["Do"]], ["unknown.Common", ["add", "at_most", "fn", "i", "less", "moved", "start", "start_in", "together", ...(job.compact ? [] : ["sub"])]],
    [`unknown.${imageName}`, ["image", "without_method"]], ["unknown.Flat", ["Back_in", "Back"]], ["unknown.Local", ["method_at", "specialized", "body_of_in", "calls_in", "got_back_in", "state_at_in", "task_of", "with_heap", "Cells", "Rest", "body_of", "calls", "cells", "got_back", "rest_of", "state_at", "vals_of"]],
    ["unknown.Scan", ["Mark", "scan", "assume_name"]],
    ["unknown.BranchScan", ["Batch", "branches_with", "bounded"]],
    ["unknown.Segments", ["resume_stack", "resume_frame", "division_ok", "division_word", "division_verb", "symbol_value", "image_ref"]],
    ["julia.Names", ["sdiv_int", "udiv_int", "srem_int", "urem_int", "checked_sdiv_int", "checked_udiv_int", "checked_srem_int", "checked_urem_int"]],
    ["julia.State", ["type", "only", "tvar", "var", "vararg", "varargs", "union", "every", "bottom", "gap", "item", "def"]],
    ["julia.Known", ["DivideError"]],
    ["unknown.FloatTerms", ["fp_word", "fp_test"]],
    ["julia.Names", [...new Set([...body.matchAll(/\b(?:fp_word image\.defs|fp_test) (\w+) /g)].map(m => m[1]!))]],
    ["julia.Known", ["UInt64"]], ["julia.Choice", ["choose"]], ["julia.Rows", ["runs"]],
    ["julia.Lists", ["each"]], ["julia.Types", ["looked_up"]], ["unknown.Local", ["now_in"]],
    ["unknown.LotRecorded", ["field", "recorded", "InstalledAt"]],
    ["julia.Run", ["lasts"]], ["julia.Choice", ["ours"]], ["unknown.BaseErrors", ["M", "call", "checked_abs", "both"]],
    ["unknown.BaseCalls", ["Site", "launch_in", "delivered_in", "Callee_in", "Returns_in", "through_in", "resumed_in", "launch", "main", "within", "Callee", "Returns", "delivered", "hop", "through", "resumed", "Reaches"]],
    ["unknown.BaseNumbers", job.compact ? [...operators, "up", "below_zero"] : []],
    ["julia.Known", ["Char"]], ["julia.Rows", ["bool"]], ["julia.Maps", ["get"]], ["julia.Lists", ["len", "set", "upto", "join"]],
    ["unknown.Objects", ["Loc", "Holds", "Extra", "replaced", "fresh", "grown", "object", "initial", "updated", "write", "allocated", "first"]],
    ["unknown.History", ["Change", "birth", "edit", "replay", "resources", "fields", "field_at", "born", "across_birth", "across_write", "changed", "consecutive"]],
    ["unknown.History", ["birth_cells", "earlier", "born_cells", "across_cells"]],
    ["unknown.Memories", ["element_at"]], ["unknown.Vector", ["vector_at"]],
    ["unknown.Paths", ["Throws", "Runs", "charge", "arrive", "fork", "empty_case"]],
    ["unknown.Both", ["Both", "on_left", "on_right"]],
    ...arrayImports,
    ["unknown.Reads", ["after_test", "after_read", "reading", "todo", "after_value", "doing", "peeled"]]];
  const m = new Map<string, string[]>();
  for (const [from, names] of all) for (const n of names) { const op = /^◌(.*)◌$/.exec(n); if (n === "[]" || n === "◌∷◌" ? body.includes("[") : op ? body.includes(` ${op[1]} `) : has(n)) m.set(from, [...(m.get(from) ?? []), n]); }
  return [...m].map(([from, ns]) => `from ${from} use ${ns.join(", ")}`).join("\n"); };

function source(body: string) {
  const b = specialize(body);
  return uses(b) + (b.includes("R.Tracks") ? "\nuse unknown.Return as R" : "") + "\n\n" + b;
}

const lib = src + "Lib.antt";
const before = readFileSync(lib, "utf8");
const old = Bun.file(file);
const previous = await old.exists() ? readFileSync(file, "utf8") : undefined;
const banner = "-- Written by flatten.ts";
if (previous && !previous.startsWith(banner)) fail("the output module is handwritten");

export class ScanLimit extends Error {}
function run(...command: string[]): string {
  const p = Bun.spawnSync(["nice", "-n", "19", antt, ...command], { cwd: here });
  if (p.exitCode !== 0 && process.env.TRACE && process.env.EVAL_WORK) writeFileSync(process.env.EVAL_WORK + "/" + mod + ".antt", readFileSync(file));
  if (p.exitCode !== 0) {
    if (process.env.TRACE) console.error(command.join(" "), p.stderr.toString(), p.stdout.toString().slice(0, 6000));
    const reason = p.stderr.toString();
    const limit = reason.includes("stopped at the step limit") ? "step limit"
      : reason.includes("out of room:") ? "memory limit" : "";
    if (limit && command[0] === "nf") throw new ScanLimit("AnTT " + limit + " during scan");
    if (limit) fail("AnTT " + limit + " checking the proof");
    fail(`AnTT could not ${command[0] === "nf" ? "follow a path in" : "check the proof for"} ${fun}. Set TRACE=1 for details.`);
  }
  return p.stdout.toString();
}

export let questions = 0;
export function normal(body: string, raw = false) {
  writeFileSync(file, raw ? body : source(body));
  questions++;
  return run("nf", "--whole", "-j", "1", "--process-memory", "6GiB", file, "question")
    .trim().replace(/^λ [^.]*\. /, "");
}
export const ask = (body: string) => parse(normal(body));
const scans = new Map<string, [number, T, number]>();
export function query(body: string, raw = false): [number, T, number] {
  const saved = scans.get(body);
  if (saved) return saved;
  const result = normal(body, raw);
  const pair = /^\((\d+), (\d+), ([\s\S]*)\)$/.exec(result);
  if (!pair) fail("scan stuck: " + result.slice(0, 260));
  if (process.env.TRACE) console.error(result.slice(0, 250));
  const answer: [number, T, number] = [+pair[1]!, parse(pair[3]!), +pair[2]!];
  scans.set(body, answer);
  return answer;
}

// Word operations are closed to the arithmetic proofs. Open just the ones
// in a machine lemma when replaying its moves.
function unfold(body: string) {
  const used = operators.filter(w => body.includes(w + " "));
  if (body.includes("pub measured")) return body.replace(/^( *)(path[0-9_]+ zero |measured f |loop[0-9_]+ zero |tracks k =)/gm, (_, pad, key) => pad + "unfolding " + [...used, "up", "below_zero"].join(" ") + "\n" + pad + key);
  return body.replace(/^ *(?:pub )?\w+ : .*$/gm, line => {
    const open = operators.filter(w => line.includes(w + " "));
    if (!open.length) return line;
    const extra = [open.some(w => w === "sle" || w === "slt") ? "up" : "",
      open.some(w => w === "flipsign" || w === "ashr") ? "below_zero" : "",
      open.includes("flipsign") && !open.includes("neg") ? "neg" : ""].filter(Boolean);
    return line + "\n" + line.match(/^ */)![0] + "unfolding " + [...open, ...extra].join(" ");
  });
}

// Probe in the destination module, then check the real proof. On a refusal
// put both the old module and the module index back as they were.
export function generate(build: () => string, raw = false) {
  const add = !before.includes(`pub mod ${mod}\n`);
  if (add) writeFileSync(lib, before + `pub mod ${mod}\n`);
  try {
    if (job.compact) compact(ask);
    else if (args.some(a => a.kind === "char")) compactCounts(ask, 32);
    const body = build().replace(/(?<=\S) {2,}/g, " ");
    const note = banner + " from the lowered code of `" + fun + "` and the definition's own runs.\n";
    const hand = !raw && job.invariant ? "\n-- The invariant supplied with the probes.\n" + job.invariant + "\n" : "";
    writeFileSync(file, note + (raw ? body + hand : source((job.compact ? unfold(body) : body) + hand)));
    run("check", "-j", "2", "--process-memory", "6GiB", file);
    if (raw) console.log(mod, readFileSync(file, "utf8").trimEnd().split("\n").length, "lines,", questions, "queries");
  } catch (e) {
    if (previous === undefined) rmSync(file, { force: true });
    else writeFileSync(file, previous);
    if (add) writeFileSync(lib, before);
    throw e;
  }
}
