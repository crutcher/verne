// The order is fixed by the archive and the bare file name.
// Keep the first forty, even when one file needs a batch of its own.
import {createHash} from "node:crypto"
import {appendFileSync, readFileSync, writeFileSync} from "node:fs"
import {basename, join} from "node:path"
import {literal, header, certify} from "./inputs"

const [root, project] = Bun.argv.slice(2)
const ranking = (file: string) =>
    createHash("sha256").update("source-methods/efe436913/" + basename(file)).digest("hex")
const rows = readFileSync(join(root, "expanded-count.tsv"), "utf8").trim().split("\n")
    .map(line => line.split("\t"))
    .filter(([,status]) => ["finish", "throw", "lowering"].includes(status))
    .sort(([a], [b]) => ranking(a).localeCompare(ranking(b)))
const manifest = certify(root, project, rows.slice(0, 40), "Draw", 5, 6300)
if (manifest.length !== 40) throw Error("Not enough files in the sample")
writeFileSync(join(root, "sample.tsv"), manifest.join("\n") + "\n")
console.log(manifest.join("\n"))

// Individual certificates, never eligible by virtue of passing this test.
// Compare both executions with the fixture even outside the syntax proof.
const extra = [
    "rule_return_in_finally", "try_finally_return", "try_finally_loop_exits",
    "try_else_arm", "try_value", "try_world_leave", "try_break_inner",
]
for (const [i, name] of extra.entries()) {
    const file = join(root, "tests/conformance/run", name)
    const mod = "CleanupCase" + (i + 1)
    const imports = header.replace("List, [], ◌∷◌", "List").replace("from sample.Reference use All, survey",
        "from sample.LengthSetup use parsed\nfrom sample.Reference use Receipt\nfrom sample.Checked use target, source, verify")
    writeFileSync(join(project, "src", mod + ".antt"), imports + `-- ${name}.jl
abbrev src : List ℕ
src = ${literal(readFileSync(file + ".jl"))}

abbrev want : List ℕ
want = ${literal(readFileSync(file + ".out"))}

pub witness : (verify base_process src want (parsed src)).0 ≡ true
unfolding prelude Rattle.cli.specs.candidates_line Rattle.cli.specs.ambiguous_line
witness = refl

pub equal : target base_process (parsed src) ≡ source base_process (parsed src)
unfolding prelude Rattle.cli.specs.candidates_line Rattle.cli.specs.ambiguous_line
equal = refl

pub result : Receipt base_process src want (parsed src)
result = (verify base_process src want (parsed src)).1 witness equal
`)
    appendFileSync(join(project, "src/Lib.antt"), "pub mod " + mod + "\n")
}
console.log("Separate transfer checks: " + extra.join(", "))

// Negative controls. A refinement proof can agree with the fixture or
// certify a different answer. Check all entries on the pinned exception
// list separately, without consulting the list when ranking the draw.
const differences: Record<string, string> = {
    closure_const_name: 'not supported by verne yet [R2500]\n1\nh\nvar"#h#h##0"\n',
    rule_tuple_of_unions: "ok\n(false, true, false)\n",
    rule_unpacking_value: "ok\n(1, 2)\n",
    method_static_order: "ok\nInt64\nInt64\n",
    method_static_relation: "ok\n(Int64, Union{Bool, Int64})\n(Int64, Union{Bool, Int64})\n",
    method_static_kind_bound: "ok\n(DataType, Union{Nothing, DataType}, true)\n",
    method_static_bound_pin: "ok\n(Union{}, Int64)\n",
}
const known = readFileSync(join(root, "tests/conformance/run/known_differences.txt"), "utf8")
    .split("\n").filter(line => line.startsWith("tests/")).map(line => line.split(" ")[0])
if (known.length !== Object.keys(differences).length) throw Error("Check the difference list")
for (const [i, path] of known.entries()) {
    const mod = "Difference" + (i + 1)
    const observed = differences[basename(path, ".jl")]
    if (!observed) throw Error("Missing prediction for " + path)
    const imports = header.replace("List, [], ◌∷◌", "List").replace("from sample.Reference use All, survey",
        "from sample.LengthSetup use parsed\nfrom sample.Reference use Receipt, check\nfrom Rattle.lexer.specs.Lex use same\nfrom std.Bool use false")
    writeFileSync(join(project, "src", mod + ".antt"), imports + `-- ${basename(path)}
abbrev src : List ℕ
src = ${literal(readFileSync(join(root, path)))}

abbrev actual : List ℕ
actual = ${literal(Buffer.from(observed))}

abbrev fixture : List ℕ
fixture = ${literal(readFileSync(join(root, path.replace(/\.jl$/, ".out"))))}

pub accepted : (check base_process src actual (parsed src)).0 ≡ true
unfolding prelude Rattle.cli.specs.candidates_line Rattle.cli.specs.ambiguous_line
accepted = refl

pub result : Receipt base_process src actual (parsed src)
result = (check base_process src actual (parsed src)).1 accepted

pub different : same actual fixture ≡ false
different = refl
`)
    appendFileSync(join(project, "src/Lib.antt"), "pub mod " + mod + "\n")
}
console.log("Known differences checked separately: " + known.length)
