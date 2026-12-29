// Where the tools are, and how they are started. Every script here uses this file.
//   RATTLE     Rattle's checkout at the commit pinned in docs/TOOLCHAIN.md
//   ANTT       its proof checker, for example $RATTLE/rattle/build/cargo/x86_64-unknown-linux-musl/release/antt
//   JULIA      the julia executable of 1.14.0-rc1, the reference
//   JULIA_RC2  the julia executable of 1.14.0-rc2
//   WORK       a folder for temporary files; without it, a new one that is removed at the end
import {cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join, resolve} from "node:path"

export const here = import.meta.dir

export function tool(name: "RATTLE" | "ANTT" | "JULIA" | "JULIA_RC2"): string {
    const path = process.env[name]
    if (!path) throw Error(`Set ${name}: the README says what it has to be.`)
    if (!existsSync(path)) throw Error(`${name} is ${path}, which doesn't exist.`)
    return resolve(path)
}

let made: string | undefined
export function work(): string {
    if (process.env.WORK) {
        mkdirSync(process.env.WORK, {recursive: true})
        return resolve(process.env.WORK)
    }
    if (!made) {
        const dir = mkdtempSync(join(tmpdir(), "exp-distance-"))
        made = dir
        process.on("exit", () => rmSync(dir, {recursive: true, force: true}))
    }
    return made
}

export type Target = "rc1" | "rc2" | "host"

/** The command of one of the three builds. `host` is rc2 with the code that it picks for this processor. */
export function julia(target: Target): string[] {
    return [tool(target === "rc1" ? "JULIA" : "JULIA_RC2"), "-O1", "--startup-file=no", "--threads=1",
        ...(target === "host" ? [] : ["-C", "x86-64"])]
}

/** Runs a command and returns what it prints. A failure stops the script with its last lines. */
export function run(command: string[], options: {cwd?: string, seconds?: number, warn?: boolean} = {}): string {
    const p = Bun.spawnSync(["timeout", "-k", "2s", (options.seconds ?? 300) + "s", ...command], {
        cwd: options.cwd ?? here,
        env: {...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1"},
    })
    const out = p.stdout.toString(), err = p.stderr.toString()
    if (p.exitCode !== 0) throw Error(`${command.slice(0, 2).join(" ")} ended with ${p.exitCode}\n${(out + err).slice(-3000)}`)
    if (options.warn && err) console.log(err.trim())
    return out
}

/** The project file of the proofs. The names are Rattle's own, and the paths are those of RATTLE. */
export function project(): string {
    const rattle = tool("RATTLE")
    return JSON.stringify({
        name: "own",
        mounts: {
            std: rattle + "/antt/lib",
            native: rattle + "/antt/lib/native",
            reals: rattle + "/antt/lib/reals",
            RattleFloats: rattle + "/rattle/logic/floats",
            RattleIeee: rattle + "/rattle/logic/semantics/ieee",
            RattleIntegers: rattle + "/rattle/logic/semantics/integers",
        },
        "native-extensions": ["nat"],
    }, null, 2) + "\n"
}

/** Copies src/ into a new project below WORK and returns its folder. */
export function assemble(): string {
    const dir = mkdtempSync(join(work(), "proof-"))
    writeFileSync(join(dir, "antt-project.json"), project())
    cpSync(join(here, "src"), join(dir, "src"), {recursive: true})
    return dir
}

/** Checks every module of a project from nothing. An axiom, a hole or a reused result is a failure. */
export function prove(dir: string): string {
    const text = run([tool("ANTT"), "report", "--no-cache", "-j", "4", "--process-memory", "8GiB", "src"],
        {cwd: dir, seconds: 900})
    writeFileSync(join(dir, "report.json"), text)
    return text
}

/** Reads the report of `prove` and requires a clean verdict. Returns the numbers of modules and declarations. */
export function verdict(text: string): {modules: number, declarations: number} {
    const report = JSON.parse(text)
    const wrong: string[] = []
    if (report.verdict !== "accepted") wrong.push("the verdict is " + report.verdict)
    if (report.trust.assumed.length) wrong.push("assumed: " + JSON.stringify(report.trust.assumed))
    for (const m of report.modules) {
        if (!m.elaborated_this_run || !m.kernel_checked) wrong.push(m.file + " was not checked in this run")
        if (m.counts.axioms || m.counts.rejected || m.counts.with_holes || m.counts.undetermined || m.holes.goals) {
            wrong.push(m.file + ": " + JSON.stringify(m.counts))
        }
    }
    if (wrong.length) throw Error(wrong.join("\n"))
    return {modules: report.sums.modules, declarations: report.sums.admitted}
}
