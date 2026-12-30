// The printed terms are witnesses. Every one has to pass a separate
// equality in Tie, using the public specifications of the built crates.
const stages = [
  ["Tokens", "tokens", "List Token"],
  ["Nodes", "nodes", "List Node × List Diagnostic"],
  ["Tree", "parsed", "a.Expr"],
  ["Base", "base-run", "Ended × Process × ℕ"],
  ["Before", "prior", "Process"],
  ["Image", "image", "Process"],
] as const;
export const loadModules = ["Cuts", ...stages.map(([mod]) => mod), "Tie"];

export function witnesses(output: string, include: (mod: string, text: string) => void) {
  const fields = output.trim().replace(/^λ ⦃this_target⦄\. record \{toks = /, "")
    .replace(/\s*\}$/, "").replaceAll("std.List.◌∷◌", "(◌∷◌)").replaceAll("std.List.[]", "[]")
    .split(/; (?:nodes|ast|mid|prior|post) = /);
  if (fields.length !== stages.length) throw Error("Unexpected prelude output");
  for (const [i, [mod, name, type]] of stages.entries()) {
    const uses: Record<string, string> = {
      Tokens: "from Rattle.lexer.types use token-Token as Token",
      Nodes: "from Rattle.syntax.types use tree-Node as Node, stream-Diagnostic as Diagnostic",
      Tree: "use Rattle.ast.specs as a",
      Base: "from Rattle.lower.specs.Run use Ended\nfrom Rattle.eval.specs.Process use Process\nfrom Prim.Native.Nat use ℕ",
      Before: "from Rattle.eval.specs.Process use Process",
      Image: "from Rattle.eval.specs.Process use Process",
    };
    include(mod, `from RattleGenerated.Prelude use ThisTarget
mod ${mod} ⦃this_target : ThisTarget⦄ where
from std.List use ${i < 2 ? "List, " : ""}[], ◌∷◌
${i < 3 ? "" : "from Rattle.base.specs use nothing\nfrom std.Option use some, none\n"}${uses[mod]}
abbrev pub ${name} : ${type}
${name} = ${fields[i]}
`);
  }
}
