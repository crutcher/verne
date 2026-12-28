// What the check.ts of returning-call, append-alias, interrupts and table-return share: a new folder under $WORK, or where the system puts
// temporary files, with a copy of the definition. It is removed at the end, unless --keep is given. --warm uses AnTT's cache.
// Set RATTLE to a checkout of Rattle, ANTT to the proof checker and JULIA to the julia of 1.14.0-rc1.
import {cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {tmpdir} from "node:os";

export const root = import.meta.dir;
export const scratch = mkdtempSync(join(resolve(process.env.WORK || tmpdir()), "proof-"));
export const definition = join(scratch, "definition");
const rattle = process.env.RATTLE;
if (!rattle) throw Error("Set RATTLE to a Rattle checkout");
const lib = resolve(rattle, "antt/lib");
const semantics = resolve(rattle, "rattle/logic/semantics");
const mounts = {
    std: lib, native: join(lib,"native"), text: join(lib,"native-text"),
    RattleIeee: join(semantics,"ieee"), RattleIntegers: join(semantics,"integers")
};
if (process.argv.includes("--keep")) console.log("Kept in", scratch);
else process.on("exit", () => rmSync(scratch, {recursive:true, force:true}));

export function project(name: string, folder: string, imports: Record<string,string>) {
    mkdirSync(join(folder,"src"), {recursive:true});
    const config = {name, mounts:{...mounts,...imports}, "native-extensions":["nat","char","string"]};
    writeFileSync(join(folder,"antt-project.json"), JSON.stringify(config));
}
export function library(folder: string) {
    const modules = readdirSync(join(folder,"src")).sort()
        .filter(f => f.endsWith(".antt") && f !== "Lib.antt")
        .map(f => "pub mod " + f.slice(0,-5) + "\n");
    writeFileSync(join(folder,"src/Lib.antt"), modules.join(""));
}
cpSync(join(root,"definition"), definition, {recursive:true});
project("julia",definition,{});

export function run(cwd: string, command: string[]) {
    const result = Bun.spawnSync(command, {cwd, stdout:"inherit", stderr:"inherit",
        env:{...process.env, DEFINITION:definition, OPENBLAS_NUM_THREADS:"1"}});
    if (!result.success) throw Error("Failed to run " + command.join(" "));
}
export function julia(cwd: string, ...args:string[]) {
    const cmd = [process.env.JULIA || "julia","-O1","--startup-file=no","--threads=1","-C","x86-64"];
    run(cwd, [...cmd,"-e",'@assert VERSION == v"1.14.0-rc1"']);
    run(cwd, [...cmd,...args]);
}
export function check(folder:string, extra:string[] = []) {
    const mode = process.argv.includes("--warm") ? [] : ["--no-cache"];
    run(folder,[process.env.ANTT || "antt","check","-j","2","--process-memory","4GiB",
        ...mode,...extra,"src"]);
}
