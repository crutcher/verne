// Decode just the grammar used by these two displays. Operators are
// values in SSA cells. A call carries no hint about its arithmetic.
import { read } from "./stage"

export type Instruction = {term: string, reads: number[], global?: number, branch?: number, returns?: boolean}
export type Method = {id: string, source: string, display: string, name: number, slots: number,
    code: Instruction[], definition: string}
export const list = (xs: string[]) => xs.length ? "[ " + xs.join(", ") + " ]" : "[]"

export function lower(file: string): Method {
    const source = read(import.meta.dir + "/" + file + ".jl")
    const exe = process.env.LOWER ?? process.env.EVAL_WORK + "/lower"
    const driver = Bun.spawnSync([exe], {stdin: Buffer.from("ir " + Buffer.from(source).toString("hex") + "\n")})
    const hex = driver.stdout.toString().trim()
    if (!driver.success || !/^(?:[a-f0-9A-F]{2})+$/.test(hex)) throw Error("lower failed on " + file)
    const display = Buffer.from(hex,"hex").toString()
    const [top, body, extra] = display.trimEnd().split("\nbody\n")
    const fn = top.match(/\ndefine_method ([a-z])\(Core.Any\) body #0\n/)
    if (!fn || !body || extra !== undefined) throw Error("Expected one unary method")
    const [names, ...lines] = body.split("\n")
    if (!/^slots #self#,[a-z](,[a-z])*$/.test(names)) throw Error("Unexpected slots")
    const slots = names.slice(6).split(",")
    const code = lines.map((line, i): Instruction => {
        const reads: number[] = []
        function operand(token: string) {
            const ref = /^([_%])([1-9]\d*)$/.exec(token)
            if (ref) {
                const slot = ref[1] === "_", j = Number(ref[2])
                if (j > (slot ? slots.length : i)) throw Error("Bad reference " + token)
                reads.push((slot ? 0 : slots.length) + j - 1)
                return "(ir." + (slot ? "slot " : "ssa ") + j + ")"
            }
            const word = /^Int64\(0x([\da-f]+)\)$/.exec(token)
            if (word) return "(ir.literal (int " + BigInt("0x"+word[1]) + "))"
            throw Error("Unsupported operand " + token)
        }
        let m
        if ((m = /^Main\.([+<-])$/.exec(line))) {
            const global = m[1].charCodeAt(0)
            return {reads, global, term: `ir.atom (ir.global ir.main [ ${global} ])`}
        }
        if ((m = /^(%\d+)\((.+), (.+)\)$/.exec(line))) {
            return {reads, term: "ir.call " + list(m.slice(1).map(operand))}
        }
        if ((m = /^goto #(\d+) if not (%\d+)$/.exec(line))) {
            const term = "ir.gotoifnot " + operand(m[2]) + " " + m[1]
            return {reads, term, branch: reads[0]}
        }
        if ((m = /^goto #(\d+)$/.exec(line))) return {reads,term:"ir.goto " + m[1]}
        if ((m = /^newvar _(\d+)$/.exec(line))) return {reads,term:"ir.newvar " + m[1]}
        if ((m = /^_(\d+) = (.+)$/.exec(line))) {
            return {reads, term:`ir.assign (ir.to_slot ${m[1]}) (ir.rhs_atom ${operand(m[2])})`}
        }
        if (line.startsWith("return ")) return {reads, returns:true, term:"ir.ret " + operand(line.slice(7))}
        return {reads,term:"ir.atom " + operand(line)}
    })
    // Show prints slot names and statements. Supply the three hidden
    // fields for a non-variadic unary definition at byte zero.
    const definition = `abbrev pub method : ir.CodeInfo
method = record {
  code = ${list(code.map(s => s.term))};
  slotnames = ${list(slots.map(s => list([...Buffer.from(s)].map(String))))};
  nargs = 2; isva = false; site = some 0 }`
    return {id:file, source, display, name:fn[1].charCodeAt(0), slots:slots.length, code, definition}
}
