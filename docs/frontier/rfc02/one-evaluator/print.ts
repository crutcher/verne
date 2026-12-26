// Stage the same checked modules for standalone AnTT. Bazel lays out
// dependencies elsewhere. This command only needs the two local checkouts.
import {mkdirSync, readFileSync, writeFileSync, cpSync, mkdtempSync} from "node:fs"
import {resolve} from "node:path"

const root = import.meta.dir
export function stage() {
  const tmp = process.env.EVAL_WORK
  if (!tmp) throw Error("Set EVAL_WORK to a scratch folder")
  const work = mkdtempSync(resolve(tmp, "one-"))
  const rattle = process.env.RATTLE ?? resolve(root, "../../../../../rattle")
  const mounts:Record<string, string> = {
    std: rattle+"/antt/lib", native: rattle+"/antt/lib/native", text: rattle+"/antt/lib/native-text",
    RattleIeee: rattle+"/rattle/logic/semantics/ieee", RattleIntegers: rattle+"/rattle/logic/semantics/integers",
    julia: resolve(root, "../definition"),
  }
  for (const [name, folder] of Object.entries({ops:"arithmetic/laws", machine:"machine", basis:"../stackless/basis", terms:"terms", driver:"prefix/model", bridge:"prefix/bridge"})) {
    const from = resolve(root, folder)
    const cfg = JSON.parse(readFileSync(from+"/antt-project.json","utf8"))
    for (const k of Object.keys(cfg.mounts)) cfg.mounts[k] = mounts[k]
    const to = work+"/"+name
    mkdirSync(to)
    cpSync(from+"/src", to+"/src", {recursive:true})
    writeFileSync(to+"/antt-project.json", JSON.stringify(cfg))
    mounts[name] = to
  }
  return mounts
}
if (import.meta.main) {
  const cwd = stage().terms
  const antt = process.env.ANTT ?? "antt"
  for (const args of [["check","src"],["nf","--whole","src/Runs.antt","check"]]) {
    const result = Bun.spawnSync([antt,args[0],"-j",process.env.JOBS??"2","--process-memory","4GiB",...args.slice(1)],
      {cwd,stderr:"inherit",stdout:args[0]=="nf"?"inherit":2})
    if (!result.success) process.exit(result.exitCode || 1)
  }
}
