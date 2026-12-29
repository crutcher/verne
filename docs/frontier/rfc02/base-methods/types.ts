// Build just the part of Rattle.<crate>.types used by these specs.
// As in tools/shell/spec_check.sh, integers here are unsigned, arrays
// are lists, and the parser's two model types are parameters of Value.
// This reads the declaration forms used here. It is not a Rattle parser.
import { readdirSync, readFileSync } from "node:fs";

const needed: Record<string, string> = {
  base: "Probe Placed ExceptionKind",
  bigfloat: "Mode Class",
  bigint: "Division",
  cli: "Effect",
  dispatch: "Range Entry Dispatched Hit Cache",
  eval: "",
  lexer: "Kind Token Change Mode DigitClass",
  lower: "",
  nat: "Rounding Logic",
  normalize: "",
  numtext: "ParseError IntError FloatError WriteError",
  semantics: "Limits",
  syntax: "Head Node Prec Value Align Down CallState BracketsState StrState OpTest After Dotted Ahead Brackets Sep Cat Ctx Diagnostic Mark State",
  types: "Node Param Decl Verdict GArg GNode TypeName Settle Trial Instance Put Opened TupView Shape PSide PList Side Up Key Var Named Check Rewrite",
  unicode: "Nesting",
  utf8: "Decoded",
};

export const crates = [...Object.keys(needed), "core", "std", "facts", "ast", "ir", "xir", "show", "platform"];

export function types(crate: string, dir: string): string | undefined {
  const selection = needed[crate];
  if (selection === undefined) return;
  const wanted = selection.split(" ").filter(Boolean);
  const lines = [
    "from Prim.Native.Nat use ℕ",
    "from std.Bool use Bool",
    "from std.List use List, [], ◌∷◌",
    "from std.Option use Option",
  ];
  const names: Record<string, string> = { bool: "Bool", IntLiteral: "IntLiteral", Scaled: "Scaled" };
  if (crate === "syntax") {
    lines.push("from Rattle.lexer.types use token-Kind, token-Token");
    Object.assign(names, { Kind: "token-Kind", Token: "token-Token" });
  }
  if (crate === "dispatch") {
    lines.push("from Rattle.base.specs use TyRef");
    names.TyRef = "TyRef";
  }
  const pending = new Map<string, { kind: string; fields: string }>();
  for (const file of readdirSync(dir).filter(n => n.endsWith(".rt")).sort()) {
    const prefix = file === "lib.rt" ? "" : file.slice(0, -3) + "-";
    const code = readFileSync(dir + "/" + file, "utf8").replace(/\/\/.*$/gm, "");
    for (const [, kind, name, fields] of code.matchAll(/^(?:pub )?(enum|struct) (\w+) \{([^{}]*)^\}/gm)) {
      if (!kind || !name || fields === undefined) throw Error("Incomplete declaration in " + file);
      if (!wanted.includes(name)) continue;
      if (pending.has(name)) throw Error("Duplicate type " + name);
      names[name] = prefix + name;
      pending.set(name, { kind, fields });
    }
    for (const [, name, num] of code.matchAll(/^pub const (\w+): u\w+ = (\d+);/gm)) {
      if (!name || !num) throw Error("Incomplete constant in " + file);
      lines.push("abbrev pub " + prefix + name + " : ℕ", prefix + name + " = " + num);
    }
    for (const [, name, size, raw] of code.matchAll(/^pub const (\w+): \[u\d+; (\d+)\] = \[([\d,\s]*)\];/gm)) {
      if (!name || !size || raw === undefined) throw Error("Incomplete array in " + file);
      const values = raw.match(/\d+/g) ?? [];
      if (Number(size) !== values.length) throw Error("Bad array size for " + name);
      lines.push("abbrev pub " + prefix + name + " : List ℕ", prefix + name + " = [ " + values.join(", ") + " ]");
    }
  }

  // Visit types mentioned in fields before declaring the surrounding type.
  function type(t: string): string {
    if (/^u(8|16|32|64|128|size)$/.test(t)) return "ℕ";
    if (t.startsWith("(")) return "(" + t.slice(1, -1).split(", ").map(type).join(" × ") + ")";
    const m = t.match(/^(Vec|Option)<(.+)>$/);
    if (m?.[2]) return "(" + (m[1] === "Vec" ? "List" : "Option") + " " + type(m[2]) + ")";
    declare(t);
    if (!names[t]) throw Error("Unknown type " + crate + "." + t);
    return names[t];
  }

  function declare(name: string) {
    const d = pending.get(name);
    if (!d) return;
    pending.delete(name);
    const data = d.kind === "enum";
    const params = name === "Value" ? " IntLiteral Scaled" : "";
    const fields = d.fields.split("\n").map(x => x.trim()).filter(Boolean).map(field => {
      const m = data ? field.match(/^(\w+)(?:\((.*)\))?,$/) : field.match(/^(?:pub )?(\w+): (.*),$/);
      if (!m?.[1]) throw Error("Unknown field in " + name + " " + field);
      if (!data) {
        if (!m[2]) throw Error("Missing type of " + name + "." + m[1]);
        return "  pub " + m[1] + " : " + type(m[2]);
      }
      const args = m[2] ? m[2].split(", ").map(type).join(" → ") + " → " : "";
      return "  " + m[1] + " : " + args + names[name] + params;
    });
    const model = params ? " (" + params.trim() + " : Type 0)" : "";
    lines.push("pub " + (data ? "data" : "record") + " " + names[name] + model + " : Type 0 where", ...fields);
  }
  for (const name of wanted) type(name);
  return lines.join("\n") + "\n";
}
