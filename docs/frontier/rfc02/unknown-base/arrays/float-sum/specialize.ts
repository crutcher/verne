// Write the modules DVector to DWhole: the proofs of ../blocks and ../src, with Float64 as the type of the elements. Lengths, positions
// and counters stay Int64. Nothing here has to be trusted: AnTT checks what comes out.    bun specialize.ts SRC
import {readFileSync, writeFileSync} from "node:fs"
import {join} from "node:path"

const modules = ["Vector", "Access", "Cuts", "Single", "Interval", "Pair",
                 "Route", "Quick", "Leaf", "Tree", "Whole"]

function adapt(name: string, text: string) {
    const renamed = new Set([...modules, "World"])
    let s = text.replace(/openbase\.(\w+)/g, (match, m) => renamed.has(m) ? "openbase.D" + m : match)
    function change(from: string, to: string) {
        if (!s.includes(from)) throw new Error(`${name} no longer contains ${from}`)
        s = s.replaceAll(from, to)
    }
    function remove(start: string, end: string) {
        const a = s.indexOf(start)
        const b = s.indexOf(end, a)
        if (a < 0 || b < 0) throw new Error(`Cannot find ${start} to ${end} in ${name}`)
        s = s.slice(0, a) + s.slice(b)
    }

    if (name === "Vector") {
        change("from julia.State use State,", "from julia.State use bits, State,")
        change("abbrev pub word :", "abbrev pub number : ℕ → Val\nnumber = bits K.Float64\n\nabbrev pub word :")
        change("word i = int (raw i)", "word i = number (raw i)")
        change("typ K.Int64", "typ K.Float64")
        change("memory_of K.Int64", "memory_of K.Float64")
    }
    if (name === "Route") remove("abbrev pub enter2", "mod _ (e : Entry)")
    if (name === "Interval") {
        change("from openbase.DVector use Data", "from openbase.DVector use number, Data")
        change("(int x)", "(number x)")
    }
    if (["Pair", "Whole", "Tree"].includes(name)) {
        // In these modules every int is an element or a subtotal.
        if (name === "Tree") change("from julia.Rows use int", "from openbase.DVector use number")
        else change("from julia.Rows use int, bool", "from julia.Rows use bool\nfrom openbase.DVector use number")
        s = s.replace(/\bint\b/g, "number")
    }
    if (name === "Leaf" || name === "Quick") {
        change("from openbase.DVector use Data", "from openbase.DVector use number, Data")
        // The counter k or i is still an Int64.
        s = s.replace(/\bint (?=[xyu]\b|\()/g, "number ")
    }
    if (name === "Tree") {
        remove("-- At most d levels", "mod _ (n : ℕ)")
        change(", ◌*◌", "")
        s = "pub from openbase.Tree use tree, room\n" + s
    }
    if (name === "Whole") {
        remove("abbrev pub ordered", "mod _ (e : Entry) (g : ℕ → ℕ)")
        s = "from openbase.Whole use ordered\n" + s
    }
    return s
}

const dir = process.argv[2]
for (const name of modules) {
    const input = readFileSync(join(dir, name + ".antt"), "utf8")
    writeFileSync(join(dir, "D" + name + ".antt"), adapt(name, input))
}
