// Assemble the definition outside the checkout, including the supplied matcher.
// All modules are siblings because both the yardstick and evaluator copy by name.
import {cpSync, mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {tables} from "./given/regex/tables";
import {project} from "../../evaluator/find";

const here = import.meta.dir, root = resolve(here, "../..");
const work = process.env.EVAL_WORK;
if (!work) throw Error("Set EVAL_WORK to a scratch directory");
const base = root + "/docs/frontier/rfc02/definition", dest = resolve(work, "definition");
const read = (file: string) => readFileSync(file, "utf8");
const write = (name: string, s: string) => writeFileSync(dest + "/src/" + name + ".antt", s);
mkdirSync(dest,{recursive:true});
cpSync(base,dest,{recursive:true});
writeFileSync(dest + "/antt-project.json", project("julia"));
function patch(file: string) {
  const p = Bun.spawnSync(["patch", "-s", "-p1", "-i", here + "/" + file], {cwd:dest});
  if (!p.success) throw Error(p.stdout.toString() + p.stderr.toString());
}
patch("export.patch");
const prev = here + "/given/regex/src/";
const modules = [...read(prev + "Lib.antt").matchAll(/^pub mod (\w+)$/gm)].map(m => m[1]!);
for (const name of modules) {
  if (name === "Tables") continue;
  write("Rx" + name, read(prev + name + ".antt").replaceAll("regex.", "julia.Rx"));
}

// Keep the base-40 digits exactly as generated. The evaluator cannot run
// native String.char_at. Short rows keep a lookup cheap in AnTT too.
const table = tables(root).module;
let code = "from Prim.Native.Nat use ℕ\nfrom Prim.Native.String use String\nfrom std.List use List, [], ◌∷◌\n";
for (const name of ["classes", "aliases"]) {
  const digits = table.match(new RegExp('^' + name + ' = "([0-W]+)"$', "m"))![1]!;
  const blocks = digits.match(/.{1,128}/g)!;
  code += "\nabbrev pub " + name + " : List String\n" + name + " = [\n  " +
    blocks.map(s => JSON.stringify(s)).join(",\n  ") + "\n]\n";
  code += "\nabbrev pub " + name + "_size : ℕ\n" + name + "_size = " + digits.length + "\n";
}
write("RxTables",code);
for (const file of ["PCRE", "RegexChecks"]) cpSync(here + "/src/" + file + ".antt", dest + "/src/" + file + ".antt");
write("Lib", read(base + "/src/Lib.antt").replace("pub mod Runtime",
  [...modules.map(m => "Rx"+m),"PCRE","RegexChecks","Runtime"].map(m => "pub mod "+m).join("\n")));
patch("join.patch");
console.log(dest);

// Prefix exports stop at a dash in the table. Mark only the seven named
// rows now routed to PCRE. Three further calls arrive through Foreign.other.
const rows = new Set(["pcre2_compile_8","pcre2_jit_compile_8","pcre2_get_ovector_pointer_8",
  "pcre2_get_ovector_count_8","pcre2_match_8","pcre2_match_data_create_from_pattern_8","pcre2_match_data_free_8"]);
const tableFile = dest+"/table.tsv";
writeFileSync(tableFile, read(tableFile).split("\n").map(line => {
  const columns = line.split("\t");
  if (rows.delete(columns[0]!)) {
    if (columns[10]!=="-") throw Error("unexpected existing row "+columns[0]);
    columns[10]="PCRE";
  }
  return columns.join("\t");
}).join("\n"));
if (rows.size) throw Error("some PCRE2 rows are missing");
