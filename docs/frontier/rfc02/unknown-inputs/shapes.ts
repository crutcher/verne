// A finite layout with unknown payloads. The definition still has to
// dispatch to the requested event. Runs must restore the entire heap.
import { commas, image, job, shaped } from "./input";
import { fail } from "./terms";

function patterns(types: string[]) {
  const names: string[] = [], binders: string[] = [], objects: string[] = [];
  function variable(name: string, type = "ℕ") {
    names.push(name);
    binders.push(`(${name} : ${type})`);
    return name;
  }
  function named(label: string) {
    const line = image.split("\n").find(l => l.startsWith(label + " = named "));
    if (!line || !/^\d+$/.test(line.split(" ")[3]!)) fail("missing type " + label);
    return "(named " + line.split(" ")[3] + " empty)";
  }
  const fields = (xs: string[]) => xs.reduceRight((rest, v) => `(more (${v}) ${rest})`, "empty");
  function term(type: string, key: string): [string, string] {
    const tuple = /^Tuple\{(.*)\}$/.exec(type);
    if (tuple) {
      const parts = tuple[1] ? commas(tuple[1]).map((t, i) => term(t, key + "_" + i)) : [];
      const ty = `(named 10 ${fields(parts.map(([t]) => "typ " + t))})`;
      return [ty, `struct ${ty} ${fields(parts.map(([, v]) => v))}`];
    }
    const [base, value] = type.split("=");
    const t = base === "Int" ? "Int64" : base === "UInt" ? "UInt64" : base!;
    if (value !== undefined && !/^\d+$/.test(value)) fail("expected unsigned bits in " + type);
    if (/^((U?Int)(8|16|32|64|128)|Float(16|32|64)|Char|Bool)$/.test(t)) {
      const ty = named(t);
      if (t === "Bool" && value === undefined) return [ty, "bool " + variable(key, "Bool")];
      return [ty, `bits ${ty} ${value ?? variable(key)}`];
    }
    if (t === "Module") return [named(t), `def ${named(t)} ${value ?? variable(key)}`];
    if (t === "Symbol") // a suffix is its length in bytes
      return [named(t), "S.sym " + (value === undefined ? variable(key, "List ℕ")
        : "[ " + Array.from({length:Number(value)}, (_, i) => variable(key + "_" + i)).join(", ") + " ]")];
    const fn = /^typeof\((\w+)\)$/.exec(t);
    if (fn || t === "Colon") {
      const ty = named(fn ? "typeof⟨" + fn[1] + "⟩" : t);
      return [ty, "struct " + ty + " empty"];
    }
    if (t === "String" || t === "SubString{String}") {
      // A suffix on a string is its length in bytes. Its final zero is extra.
      const n = Number(value ?? 1);
      if (n > 64) fail("choose a short string");
      const ref = `(made (S.start 0) ${objects.length})`;
      const bytes = Array.from({length:n}, (_, i) => variable(key + "_" + i));
      const cells = [...bytes, "0"].map(b => `some (bits UInt8 ${b})`).join(", ");
      objects.push(`(${ref}, record { type = String; at = some ${variable(key + "_at")}; bytes = ${n + 1}; cells = [ ${cells} ] })`);
      const s = "ref String " + ref;
      if (t === "String") return ["String", s];
      const id = image.match(/^SubString′ = (\d+)$/m)?.[1];
      if (!id) fail("missing SubString declaration");
      const ty = `(named ${id} (more (typ String) empty))`;
      return [ty, `struct ${ty} ${fields([s, "i 0", "i " + n])}`];
    }
    fail("unknown input layout " + type);
  }
  const values = types.map((t, i) => term(t, "arg" + i)[1]);
  if (!names.length) fail("choose at least one unknown input");
  const rest = (w: string) => objects.length ?
    `(with_heap (join image.heap (${objects.join(" ∷ ")} ∷ w.heap)) ${w})` : w;
  return { values, names, params: binders.join(" "), rest };
}
export const layout = shaped ? patterns(job.types!) : undefined;
