// Adapted from fast-paths/types.ts for the pinned crates.
// The standalone analogue of the Rattle-generated types used in the
// import closure. Read the declarations and numeric tables from .rt.
// These do not define operations or outcomes. See tools/shell/spec_check.sh.
import { readFileSync } from "node:fs";

// A file stem and the declarations needed from it. "*" includes numeric tables.
export const types: Record<string, Record<string, string>> = {
  base: { values: "ExceptionKind ANYTYPE" },
  nat: { lib: "Logic Rounding" },
  utf8: { lib: "Decoded" },
  unicode: { bidi: "Nesting", width: "*", category: "*", grapheme_table: "*" },
  lexer: { token: "Kind Token", numbers: "DigitClass", literals: "Mode", unicode: "*" },
  syntax: { tree: "Head Node", classes: "Prec *", stream: "Diagnostic Mark Ahead Brackets Sep Cat Ctx Dotted", parser: "OpTest After CallState BracketsState StrState" },
  types: { lib: "Node Param Decl NO_MODULE NO_WRAPPER UNMODELLED_SIZE", builtins: "*", build_ids: "MODULE_BASE MODULE_CORE" },
  dispatch: { lib: "Entry Dispatched Hit Cache SLOTS" },
  eval: { base_methods: "*" },
};

export function declarations(name: string, base: string, items: Record<string, string>): string {
  const known: Record<string, string> = { bool: "Bool", usize: "ℕ", u8: "ℕ", u16: "ℕ", u32: "ℕ", u64: "ℕ" };
  const head = ["from Prim.Native.Nat use ℕ"], out: string[] = [];
  if (name === "syntax") {
    head.push("from Rattle.lexer.types use token-Kind");
    known.Kind = "token-Kind";
  }
  function type(s: string): string {
    if (known[s]) return known[s]!;
    const m = /^(Vec|Option)<(.+)>$/.exec(s);
    if (!m) throw Error("unknown field type " + s);
    return (m[1] === "Vec" ? "List" : "Option") + " (" + type(m[2]!) + ")";
  }
  for (const [file, names] of Object.entries(items)) {
    const prefix = file === "lib" ? "" : file + "-";
    const source = readFileSync(base + "/src/" + file + ".rt", "utf8").replace(/\/\/[^\n]*/g, "");
    const wanted = new Set(names.split(" "));
    for (const [, kind, short, fields] of source.matchAll(/^(?:pub )?(struct|enum) (\w+) \{([^}]+)\}/gm)) {
      if (!wanted.delete(short!)) continue;
      const id = prefix + short, record = kind === "struct";
      out.push("pub " + (record ? "record " : "data ") + id + " : Type 0 where");
      for (const line of fields!.split("\n").map(s => s.trim()).filter(Boolean)) {
        if (record) {
          const [, key, t] = /^pub (\w+): (.+),$/.exec(line)!;
          out.push("  pub " + key + " : " + type(t!));
        } else {
          const [, tag, args] = /^(\w+)(?:\((.+)\))?,$/.exec(line)!;
          out.push("  " + tag + " : " + [...(args ? args.split(", ").map(type) : []), id].join(" → "));
        }
      }
      known[short!] = id;
    }
    for (const [, c, n] of source.matchAll(/^pub const (\w+): (?:u32|usize) = (\d+);/gm)) {
      if (!wanted.delete(c!) && !wanted.has("*")) continue;
      out.push("abbrev pub " + prefix + c + " : ℕ", prefix + c + " = " + n);
    }
    if (wanted.delete("*")) {
      for (const [, c, size, ns] of source.matchAll(/^pub const (\w+): \[u(?:8|32|64); (\d+)\] = \[([^\]]+)\];/gm)) {
        const values = ns!.trim().replace(/,$/, "").split(/,\s*/);
        if (values.length !== Number(size) || values.some(v => !/^\d+$/.test(v))) throw Error("table " + c);
        out.push("abbrev pub " + prefix + c + " : List ℕ", prefix + c + " = [ " + values.join(", ") + " ]");
      }
    }
    if (wanted.size) throw Error("missing " + file + " " + [...wanted]);
  }
  const body = out.join("\n");
  if (/\bBool\b/.test(body)) head.push("from std.Bool use Bool");
  if (/\bOption\b/.test(body)) head.push("from std.Option use Option");
  if (/\bList\b/.test(body)) head.push("from std.List use List" + (body.includes(" = [") ? ", [], ◌∷◌" : ""));
  return head.join("\n") + "\n" + body + "\n";
}
