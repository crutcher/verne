// Bring the trace's complete body table into the same AnTT project.
// This small reader understands the displays in this prelude only.
// The loader and this reader are outside the theorem. The proof of a hit
// works for every choice of the first 23 bodies.
import { driver } from "./controls"
import { list } from "./lower"
import { index, read, write } from "./stage"

const bytes = (s: string) => list([...Buffer.from(s)].map(String))

function operand(s: string): string {
    let m
    if ((m = /^([_%])(\d+)$/.exec(s))) return "(ir." + (m[1] === "_" ? "slot " : "ssa ") + m[2] + ")"
    if ((m = /^(Base|Core|Main)\.([a-zA-Z_]+|[!:=<>+\-]+)$/.exec(s)))
        return "(ir.global ir." + m[1].toLowerCase() + " " + bytes(m[2]) + ")"
    if ((m = /^Int64\((0x[0-9a-f]+)\)$/.exec(s))) return "(ir.literal (int " + BigInt(m[1]) + "))"
    if ((m = /^String\(([a-zA-Z .-]*)\)$/.exec(s))) return "(ir.literal (str " + bytes(m[1]) + "))"
    if (s === "nothing") return "(ir.literal nothing)"
    if (s === "false") return "(ir.literal (bool false))"
    throw Error("Unknown prelude operand " + s)
}

function statement(s: string): string {
    let m
    if ((m = /^goto #(\d+) if not (.+)$/.exec(s))) return "ir.gotoifnot " + operand(m[2]) + " " + m[1]
    if ((m = /^goto #(\d+)$/.exec(s))) return "ir.goto " + m[1]
    if ((m = /^newvar _(\d+)$/.exec(s))) return "ir.newvar " + m[1]
    if ((m = /^return (.+)$/.exec(s))) return "ir.ret " + operand(m[1])
    if ((m = /^_(\d+) = (.+)$/.exec(s))) return "ir.assign (ir.to_slot " + m[1] + ") (ir.rhs_atom " + operand(m[2]) + ")"
    if ((m = /^([^()]+)\((.*)\)$/.exec(s))) {
        const args = m[2] ? m[2].split(", ").map(operand) : []
        if (m[1] === "new") return "ir.new_struct " + list(args)
        return "ir.call " + list([operand(m[1]), ...args])
    }
    return "ir.atom " + operand(s)
}

function body(text: string) {
    const [meta, slots, ...code] = text.split("\n")
    const fields = /^(\d+) ([01]) (\d*)$/.exec(meta)
    if (!fields || !/^slots [a-zA-Z0-9#,_-]*$/.test(slots)) throw Error("Unknown CodeInfo display")
    const names = slots === "slots " ? [] : slots.slice(6).split(",").map(bytes)
    return "record { code = " + list(code.map(statement)) + ";\n    slotnames = " + list(names)
        + "; nargs = " + fields[1] + "; isva = " + (fields[2] === "1")
        + "; site = " + (fields[3] ? "some " + fields[3] : "none") + " }"
}

export function prelude(dir: string) {
    const text = driver("trace", read(import.meta.dir + "/f.jl").trimEnd() + "\nf(41)\n")
    write(dir + "/prelude.trace", text)
    const [top, ...entries] = text.split("\nguards ")[0].split("\nentry ")
    const guard = /^guards decl (\d+) arg 41 world (\d+) latest (\d+) base (\d+)$/m.exec(text)
    if (!guard || !top.startsWith("prelude 23\n") || entries.length !== 24 ||
        !top.includes("\ndefine_method f(Core.Any) body #23\n") ||
        !text.endsWith("\nbody 24\n" + entries[23].slice(entries[23].indexOf("\n") + 1)
            + "\nturn 24 1 99998\nturn 24 2 99997\nturn 24 3 99996\nturn 24 4 99995\nturn 0 3 99998\nresult i2a\n"))
        throw Error("Unexpected increment entry or trace")
    const caller = top.split("\ntop\n").at(-1)!.split("\nturn ")[0]
    const header = `from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Option use some, none
from std.Bool use true, false
from Rattle.base.specs use str, int, bool, nothing
use Rattle.ir.specs as ir`
    const bodies = entries.map(body)
    const data = [header, "abbrev pub pre : List ir.CodeInfo\npre = " + list(bodies.slice(0, 23)),
        "abbrev pub increment : ir.CodeInfo\nincrement = " + bodies[23],
        "abbrev pub caller : ir.CodeInfo\ncaller = " + body("0 0 \n" + caller),
        ...["decl", "world", "latest", "baseWorld"].map((n, i) => "abbrev pub " + n + " : ℕ\n" + n + " = " + guard[i+1])]
    write(dir + "/src/PreludeTable.antt", data.join("\n\n") + "\n")
    for (const name of ["Prelude", "PreludeRun"]) {
        const source = "/" + name + ".antt"
        write(dir + "/src" + source, read(import.meta.dir + source))
    }
    index(dir)
    console.log("Increment at body 24 after 23 prelude bodies,", guard[0])
}

if (import.meta.main) prelude(process.argv[2])
