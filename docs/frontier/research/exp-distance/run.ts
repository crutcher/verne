// Everything from nothing:  bun run.ts
// One part of it:           bun run.ts typed | disassembly | bytes | proof | sweep | second
// The output of a whole run is in results/run.txt.
import {assemble, here, julia, prove, run, verdict, type Target} from "./setup.ts"

const bun = (file: string, ...args: string[]) => run([process.execPath, file, ...args], {seconds: 900}).trim()
const sweep = (build: Target, name: string) => run([
    ...julia(build).filter(arg => arg !== "--threads=1"), "--threads=4",
    "sweep.jl", process.env.MILLIONS ?? "10", name], {seconds: 900}).trim()
const parts: Record<string, () => string> = {
    typed: () => bun("extract.ts"),
    disassembly: () => bun("native.ts") + "\n" + run([...julia("rc2"), "probe.jl"]).trim(),
    bytes: () => bun("bytes/run.ts"),
    proof: () => {
        const {modules, declarations} = verdict(prove(assemble()))
        return `AnTT accepts ${declarations} declarations in ${modules} modules: no hole, no axiom, nothing from a cache`
    },
    // The same inputs for each build. MILLIONS sets how many, 10 by default.
    sweep: () => (["rc1", "rc2", "host"] as Target[]).map(build => sweep(build, "exp")).join("\n"),
    second: () => [bun("second/run.ts", "--cold"), sweep("rc2", "exp2"), sweep("host", "exp2")].join("\n"),
}
const asked = Bun.argv.slice(2)
const unknown = asked.filter(name => !(name in parts))
if (unknown.length) throw Error(`There is no part ${unknown.join(", ")}. The parts are ${Object.keys(parts).join(", ")}.`)
process.chdir(here)
for (const name of asked.length ? asked : Object.keys(parts)) {
    const start = performance.now()
    const text = parts[name]!()
    console.log(`== ${name}, ${((performance.now() - start) / 1000).toFixed(0)} s\n${text}`)
}
