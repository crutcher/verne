import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { jobs, type Job } from "./catalog";
import { fail, parse, type T, shape } from "./terms";

// Types apart, by the commas outside of braces.
export const commas = (s: string) => {
  let depth = 0;
  return [...s].reduce((parts, c) => {
    depth += +(c === "{") - +(c === "}");
    if (c === "," && !depth) parts.push(""); else parts[parts.length - 1] += c;
    return parts;
  }, [""]);
};

const { values, positionals } = parseArgs({
  args: process.argv.slice(2), allowPositionals: true,
  options: { shapes: { type: "boolean" }, "float-terms": { type: "boolean" }, dispatch: { type: "boolean" }, "batch-tests": { type: "boolean" }, image: { type: "string" }, source: { type: "string" }, line: { type: "string" }, loop: { type: "string" }, window: { type: "boolean" }, types: { type: "string" }, replay: { type: "string" }, bind: { type: "string" }, "loop-only": { type: "boolean" } },
});
export const replay = values.replay;
export const bindings = values.bind;
if (bindings !== undefined && !replay) fail("--bind requires --replay");
export const batchTests = values["batch-tests"];
export const floatTerms = !!values["float-terms"];
if (floatTerms && !batchTests) fail("--float-terms requires --batch-tests");
export const dispatch = values.dispatch;
export const shaped = values.shapes;
if (shaped && (!dispatch || !batchTests || replay || values.loop || values.window))
  fail("--shapes requires --batch-tests --dispatch on a whole call");
if (dispatch && (!values.types || !values.image || values.loop || replay || values["loop-only"]))
  fail("--dispatch needs --types and --image on a whole call");
export const loopOnly = values["loop-only"];
export const windowed = values.window;
export const fun = positionals[0]!;
export const job: Job = Object.hasOwn(jobs, fun) && !values.image && !values.source && !values.loop && !values.types
  ? jobs[fun]! : { module: positionals[1]!, types: values.types === undefined ? undefined : commas(values.types) };
export const mod = positionals[1] ?? job.module;
if (!fun || positionals.length > 2 || !mod || !/^[A-Z]\w*$/.test(mod))
  fail("use bun flatten.ts FUNCTION [Module] [--image ImageModule] [--source FILE.jl] [--line N] [--loop FUNCTION:LINE] [--window] [--types TYPE,...]");
export const imageName = basename(values.image ?? job.image ?? "ProgramsImage", ".antt");
if (!/^[A-Z]\w*$/.test(imageName) || imageName === mod) fail("choose an image module in src distinct from the output");
export const image = readFileSync(`${import.meta.dir}/src/${imageName}.antt`, "utf8");
const file = basename(values.source ?? job.source ?? "programs.jl");
const source = file.replaceAll(".", "·").replaceAll(" ", "_");
function select(line?: string | number, name = fun) {
  const prefix = name + "‹" + source + ":" + (line ? line + "›" : "");
  const methods = image.split("\n\n").flatMap(d => {
    const start = d.indexOf("\n" + prefix);
    return start < 0 || !d.includes("body = some") ? [] : [d.slice(start + 1)];
  });
  if (methods.length !== 1) fail(`expected one body for ${name} in ${file}, found ${methods.length} in ${imageName}. Select a method with --line`);
  return methods[0]!;
}
const entry = select(values.line ?? job.line);
const loop = values.loop?.match(/^(.+):([1-9][0-9]*)$/);
if (values.loop !== undefined && !loop) fail("use --loop FUNCTION:LINE from the same source file");
if (loop) job.loopLine = Number(loop[2]);
const text = job.loopLine ? select(job.loopLine, loop?.[1]) : entry;
export function id(name: string) {
  const n = Number(image.split("\n").find(l => l.startsWith(`typeof⟨${name}⟩ = named `))?.split(" ")[3]);
  if (!Number.isSafeInteger(n)) fail(`no function ${name} in ${imageName}`);
  return n;
}
// The method name can be local while the function type includes its
// module. Read that type from the selected signature when present.
function receiver(body: string, name: string) {
  const qualified = /\(typ typeof⟨([^⟩]+)⟩\)/.exec(body.split(";")[0]!)?.[1];
  return id(qualified ?? name);
}
const simpleType = shaped && /sig = named Tuple′ \(more \(typ Type⟨(\w+)⟩\)/.exec(entry)?.[1];
export const number = simpleType ? Number(image.match(new RegExp("^" + simpleType + " = named (\\d+)", "m"))?.[1]) : receiver(entry, fun);
export const callee = simpleType ? `typ (named ${number} empty)` : `fn ${number}`;
export const loopNumber = loop ? receiver(text, loop[1]!) : number;
const events = new Map([...image.matchAll(/^  adds (\S+?),? +-- (\d+)$/gm)].map(m => [m[1]!, Number(m[2])]));
export const event = events.get(text.split(" ")[0]!)!;
if (dispatch && !Number.isSafeInteger(event)) fail("no event for the selected method");

// Keep the short names in the original examples. Never edit a shared import to switch images.
export function specialize(body: string): string {
  if (imageName !== "BaseImage" && (job.cuts || job.calls))
    return body.replace(/\b(launch|delivered|Callee|Returns|through|resumed)\b/g, "$1_in image");
  return imageName === "ProgramsImage" ? body :
    body.replace(/(?<!\.)\b(calls|got_back|state_at|body_of|Back|start)\b/g, "$1_in image");
}

// The exported method signature, never the spelling of a slot or a function,
// determines each initial value. Use --types to choose a vector instance of a type variable.
type Argument = { kind: "word" | "uint" | "vec" | "bool" | "char"; name: string } | { kind: "box"; name: string; ty: string };
function layout(text: string, event: number) {
  const method = Number.isSafeInteger(event) ? `method_at image ${event}` : `body_of ${loopNumber}`;
  const specialized = /statics = \[ [^,\]]+ \]/.test(text);
  const loopArity = Number(/nargs = (\d+)/.exec(text)![1]);
  const slots = /slots = \[([\s\S]*?)\]/.exec(text)![1]!.match(/'[^']*'/g)!.map(s => s.slice(1, -1));
  const label = (n: number) => /^[A-Za-z]\w*$/.test(slots[n]!) && !/^(num_|ssa)/.test(slots[n]!) ? slots[n]! : "x";
  const code = [...text.slice(text.indexOf("code = ["), text.indexOf("lines = [")).matchAll(/^      (.*?),?  -- \d+$/gm)].map(m => m[1]!);
  const heads = [...new Set(code.flatMap((s, n) => {
    const to = /^goto(?:ifnot .*)? (\d+)$/.exec(s);
    return to && +to[1]! <= n + 1 ? [+to[1]!] : [];
  }))];
  // SSA references which cross a loop head. The proof will check sufficiency.
  const keep = [...new Set(heads.flatMap(pc => code.slice(pc - 1).flatMap(s =>
    [...s.matchAll(/\bssa (\d+)/g)].map(m => +m[1]!).filter(k => k < pc))))];
  return { method, specialized, loopArity, label, code, heads, keep };
}
export const entryLayout = layout(text, event);
export const { method, code, heads, keep, label } = entryLayout;

// A wrapper can enter a loop in another source file. The function
// number lets us pause on the way in. The method object distinguishes
// overloads of that function even when they have equal arity.
export function helpers() {
  const byObject = new Map<number, ReturnType<typeof layout>>();
  const ids = new Set<number>();
  for (const block of image.split("\n\n")) {
    if (!block.includes("body = some") || !block.includes("      goto")) continue;
    const decl = /^(\S+) = record \{/m.exec(block)?.[1];
    const index = decl && events.get(decl);
    const p = /object = start (\d+);/.exec(block)?.[1];
    const fn = /\(typ typeof⟨([^⟩]+)⟩\)/.exec(block)?.[1];
    if (typeof index !== "number" || !p || !fn) continue;
    const frame = layout(block, index);
    if (!frame.heads.length) continue;
    byObject.set(Number(p), frame);
    ids.add(id(fn));
  }
  return { byObject, ids: [...ids] };
}

function unbind(t: T): T { return t.op === "every" ? unbind(t.args[1]!) : t; }
export const args: Argument[] = [];
// A concrete signature can be checked by the definition's own dispatch
// even when the exported method pattern has no convenient spelling.
if (shaped) {
  // The pattern can supply several parameters per argument. shapes.ts
  // takes them apart after the image's type numbers are known.
} else if (dispatch) {
  const kinds = { Int: "word", UInt64: "uint", "Vector{Int}": "vec", Bool: "bool", Char: "char" } as const;
  for (const [index, type] of job.types!.entries()) {
    if (!Object.hasOwn(kinds, type)) fail("unknown argument type " + type);
    args.push({ kind: kinds[type as keyof typeof kinds], name: "arg" + index });
  }
} else infer();

function infer() {
  const sig = unbind(parse(/sig = ([^;]+);/.exec(entry)![1]!));
  let tail = sig.args[1]!.args[1]!;
  const names = new Set<string>();
  const parameters: T[] = [];
  while (tail.op === "more") {
    parameters.push(unbind(tail.args[0]!.args[0]!));
    tail = tail.args[1]!;
  }
  if (!code.length || parameters.length + 1 !== +/nargs = (\d+)/.exec(entry)![1]!) fail("cannot read method code or signature");
  // The signature counts the tuple slot. The actual call supplies its elements.
  if (entry.includes("isva = true")) {
    const last = parameters.pop()?.op.match(/^Vararg⟨(\w+)⟩$/);
    if (!last || !job.types || job.types.length < parameters.length) fail("select the arguments of a Vararg method with --types");
    while (parameters.length < job.types.length) parameters.push(parse(last[1]!));
  }
  for (const arg of parameters) {
    const stem = label(args.length + 1);
    const name = names.has(stem + "0") ? stem + (args.length + 1) + "0" : stem + "0";
    names.add(name);
    const sequence = /^union\(Tuple,every\((#s[0-9]+#[0-9]+),named\(AbstractArray′,more\(typ\(var\(\1\)\),more\(bits\(Int64,1\),empty\)\)\)\)\)$/.test(shape(arg));
    if (arg.op === "Bool" || (["Any", "var", "Integer", "Real", "Number"].includes(arg.op) && job.types?.[args.length] === "Bool"))
      args.push({ kind: "bool", name });
    else if (arg.op === "Char" || (["Any", "var", "AbstractChar"].includes(arg.op) && job.types?.[args.length] === "Char"))
      args.push({ kind: "char", name });
    else if ((sequence || ["Any", "var", "Array", "AbstractArray"].includes(arg.op)) && job.types?.[args.length] === "Vector{Int}") args.push({ kind: "vec", name });
    else if (["Int64", "Any", "Integer", "Real", "Number", "var"].includes(arg.op) || shape(arg) === "union(Int128,union(Int64,union(UInt128,UInt64)))") args.push({ kind: "word", name });
    else if (["AbstractVector", "Vector", "Vector⟨Int64⟩", "named(Array′,more(typ(Int64),more(bits(Int64,1),empty)))", "named(Array′,more(typ(var(T)),more(bits(Int64,1),empty)))",
              "named(AbstractArray′,more(typ(var(T)),more(typ(var(N)),empty)))"].includes(shape(arg).replace(/#\d+/g, "")))
      args.push({ kind: "vec", name });
    else {
      const id = image.split("\n").find(l => l.startsWith(`${arg.op} = named `))?.split(" ")[3];
      const decl = image.split("\n").find(l => l.includes(`-- ${id} ${arg.op}`));
      if (!id || !decl?.includes("types = [ Int64 ]") || !decl.includes("kind = mutable 1")) fail(`argument type ${shape(arg)}`);
      args.push({ kind: "box", name, ty: `(named ${id} empty)` });
    }
  }
  if (job.types) {
    const actual = args.map(a => a.kind === "vec" ? "Vector{Int}" : a.kind === "word" ? "Int" : a.kind === "bool" ? "Bool" : a.kind === "char" ? "Char" : a.kind === "uint" ? "UInt64" : a.ty);
    if (actual.join(",") !== job.types.join(",")) fail(`the selected signature specializes to (${actual.join(", ")})`);
  }
}
if (windowed && (job.proof || args.filter(a => a.kind === "vec").length !== 1))
  fail("--window needs a single fixed-size vector");
