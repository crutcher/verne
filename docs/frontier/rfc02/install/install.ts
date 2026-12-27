// Install in the same history that stackless, jump and emit import.
// A refusal puts the previous sources back, including the old world guards.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { createHash } from "node:crypto";
import { generate } from "../stackless/lower";
import { extend, items } from "./extend";
import { registry } from "./image";

const here = import.meta.dir, root = resolve(here, ".."), repo = resolve(root, "../../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const imageFile = "stackless/basis/src/ProgramsImage.antt", listFile = "stackless/methods.tsv";
const record = "install/installed.tsv";
const old = new Map<string, string | undefined>();
function put(path: string, text: string) {
  const file = resolve(root, path);
  if (!old.has(file)) old.set(file, existsSync(file) ? read(file) : undefined);
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, text);
}
function restore() {
  for (const [file, text] of old) {
    if (text !== undefined) writeFileSync(file, text);
    else if (existsSync(file)) unlinkSync(file);
  }
}

const begin = performance.now();
let start = begin, step = "input";
function next(name: string) {
  console.log(step, ((performance.now()-start)/1000).toFixed(3), "s");
  start = performance.now();
  step = name;
}
function command(args: string[], log: string) {
  const r = Bun.spawnSync(["nice", "-n", "19", ...args], { cwd: repo, maxBuffer: 32 << 20 });
  const out = r.stdout.toString(), err = r.stderr.toString();
  writeFileSync(log, err + out);
  if (!r.success) {
    const lines = (err + out).split("\n");
    const why = lines.find(l => /error:|ERROR: LoadError|^FAIL|: [A-Z]\w+: /i.test(l)) ?? lines.find(Boolean);
    throw Error((why || r.signalCode || r.exitCode) + " (see " + log + ")");
  }
  return out;
}

// Extending the history invalidates every earlier table. Their guards are
// constants in the generated sources, checked when each table is built.
function guards(world: number) {
  const paths = ["emit/src/rows.rt", "emit/vector/src/row.rt"];
  for (const dir of ["second-method", "install"]) {
    for (const p of new Bun.Glob("generated/*/src/rows.rt").scanSync({cwd: root + "/" + dir}))
      paths.push(dir + "/" + p);
  }
  for (const path of paths)
    put(path, read(path).replace(/pub const WORLD: usize = \d+;/, `pub const WORLD: usize = ${world};`));
  put("emit/table.tsv", read("emit/table.tsv").replace(/^(ProgramsImage\t[^\t]+\t\d+\t)\d+/gm, (_, s) => s + world));
}

async function install(name: string, typeList: string, file: string) {
  if (!name || !typeList || !file || !process.env.EVAL_WORK)
    throw Error("set EVAL_WORK and run bun install.ts NAME TYPES FILE");
  const types = typeList.split(",").map(t => {
    if (t === "Int64" || t === "Int") return "i";
    if (t === "Bool") return "b";
    throw Error("unsupported argument " + t);
  }).join("");
  if (!/^(i|ii|b)$/.test(types)) throw Error("unsupported dispatch signature " + typeList);

  const work = mkdtempSync(resolve(process.env.EVAL_WORK, "install-"));
  const source = resolve(file);
  const hash = createHash("sha256").update(read(source)).digest("hex");
  const key = [name, types, basename(file), hash].join("\t") + "\t";
  const history = existsSync(resolve(root, record)) ? read(record) : "";
  const seen = history.split("\n").find(s => s.startsWith(key))?.slice(key.length);
  const before = read(imageFile), list = read(listFile);
  console.log(name, typeList, work);
  next("export and rc1");
  command([process.env.JULIA || process.env.HOME + "/.local/opt/julia-1.14.0-rc1/bin/julia",
    "-O1", "--startup-file=no", "--threads=1", "-C", "x86-64", here + "/export.jl",
    name, types, source, work, resolve(root, imageFile)], work + "/export.log");
  next("interpreter");
  const result = seen ? { image: before, list, method: registry(before, list).methods.find(m => m.decl === seen) }
                      : extend(before, list, work, types);
  const { image, method } = result;
  if (!method?.fn) throw Error("missing installation " + seen);
  if (method.types !== types || method.name !== name.replace(/^Base\./, ""))
    throw Error("signature differs from the request");
  const files = generate(image, result.list);
  const world = items(image, "events").length;
  console.log("method", method.decl, "word", method.id, "event", method.event, "world", world);
  put(imageFile, image);
  put(listFile, result.list);
  for (const [path, data] of Object.entries(files)) put("stackless/" + path, data);
  guards(world);

  // These modules read ProgramsImage on import. Load them only after the
  // new image and all its names have been materialised together.
  next("derive");
  const { stage } = await import("../second-method/stage");
  const { derive, verify } = await import("../second-method/derive");
  const { lower, hasLoop } = await import("../second-method/lower");
  const { packageRow } = await import("../second-method/build");
  const p = stage();
  console.log("proof project", p.dir);
  const { f } = derive(p, method.fn, types);
  if (f.event !== method.event) throw Error("definition chose " + f.decl);
  const end = f.moves + 2;
  console.log("moves including dispatch and return", end, "answer", f.result);
  next("jump");
  const row = lower(f, p.from);
  p.put("Row", row.files["specs/" + row.name + ".antt"]!.replace("Rattle.jump.specs.Rule", "trial.Rule"));
  const dir = "install/generated/" + row.crate;
  packageRow((path,text) => put(dir + "/" + path, text), row, end, method.word, method.arity === 1, hasLoop(method.code));
  next("AnTT");
  verify(p);
  next("Rattle and link");
  const path = "docs/frontier/rfc02/" + dir;
  command(["bazel", "build", "--jobs=2", "//" + path + ":" + row.crate], work + "/build.log");
  next("budgets and edges");
  const stdout = command(["bazel-bin/" + path + "/" + row.crate], work + "/run.log");
  const actual = stdout.split("\n").filter(l => l.startsWith("edge ")).map(l => {
    const [, x, y, type, v] = l.split(" ");
    return (method.arity === 1 ? [x,type,v] : [x,y,type,v]).join(" ");
  }).sort();
  const expected = read(work + "/oracle").trim().split("\n").sort();
  if (!actual.length || actual.join("\n") !== expected.join("\n")) throw Error("edge results differ from rc1 in " + work);
  if (!seen) put(record, history + key + method.decl + "\n");
  next("done");
  console.log("accepted", row.crate, actual.length, "inputs, budgets 0.." + (end+2),
    "total", ((performance.now()-begin)/1000).toFixed(3), "s");
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 5) throw Error("use bun install.ts NAME TYPES FILE");
    await install(process.argv[2]!, process.argv[3]!, process.argv[4]!);
  } catch (e) {
    restore();
    console.error("stopped at", step, ((performance.now()-start)/1000).toFixed(3), "s:", (e as Error).message);
    process.exitCode = 1;
  }
}
