// Run from docs/frontier/rfc02/round-1227/exp-distance. Compare the actual methods, then check the proofs.
import {strict as assert} from "node:assert"
import {mkdtempSync, rmSync} from "node:fs"
const dir = mkdtempSync((process.env.EVAL_WORK ?? "/tmp") + "/images-")
const run = (args: string[]) => {
    const p = Bun.spawnSync(["timeout", "-k", "2s", "105s", ...args],
        {env: {...process.env, OPENBLAS_NUM_THREADS: "1", JULIA_NUM_GC_THREADS: "1"}})
    if (p.exitCode !== 0) throw Error(p.stderr.toString() + p.stdout.toString().slice(-900))
    return p.stdout.toString() + (args[1] === "check" ? p.stderr.toString() : "")
}
let text = `-- Three snapshots of Julia's exp. Fetch bytes from left to right.
-- Table and literal offsets count bytes back from the method entry.
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌

abbrev pub Image : Type 0
Image = ℕ × ℕ × ℕ × List (ℕ × ℕ)
`
const samples: BigUint64Array[] = []
for (const name of ["rc1","rc2","host"]) {
    const v = name === "rc1" ? "rc1" : "rc2"
    const out = dir + "/" + name
    const julia = [(process.env.JULIAS ?? "/opt") + "/julia-1.14.0-" + v + "/bin/julia",
        "-O1", "--startup-file=no", "--threads=1", ...(name === "host" ? [] : ["-C", "x86-64"])]
    const image = run([...julia, "bytes/snapshot.jl", name, out])
    const printed = run([...julia, "-e", "println(exp(parse(Float64,ARGS[1])))", "0.3668358146773585"])
    assert.equal(printed, name === "host" ? "1.4431609538157721\n" : "1.4431609538157724\n")
    console.log(name, printed.trim())
    text += "\nabbrev pub " + name + " : Image\n" + image
    samples.push(new BigUint64Array(await Bun.file(out).arrayBuffer()))
}
rmSync(dir, {recursive: true})
const [old, pinned, host] = samples
assert.deepEqual(old, pinned)
assert.equal(pinned.length, 2 * 27892)
assert.equal(pinned.length, host.length)
const gaps: string[] = []
for (let i = 0; i < pinned.length; i += 2) {
    assert.equal(pinned[i], host[i])
    if (pinned[i+1] === host[i+1]) continue
    const row = [pinned[i], pinned[i+1], host[i+1]].map(x => "0x" + x.toString(16).padStart(16,"0"))
    gaps.push("    (" + row.join(", ") + ")")
}
console.log(pinned.length/2, "accuracy cases each. Pinned rc1 and rc2 agree. Host differences", gaps.length)
text += "\n-- Input, pinned result, host result.\nabbrev pub gaps : List (ℕ × ℕ × ℕ)\ngaps = [\n" +
        gaps.join(",\n") + " ]\n"
if (Bun.argv.includes("--write")) await Bun.write("src/Image.antt", text)
assert.equal(await Bun.file("src/Image.antt").text(), text, "The images or test results have changed")
console.log("All three snapshots and the differences match")
const proof = run(["antt", "check",
    "--no-cache", "-j", "1", "--process-memory", "4GiB", "src"])
assert.match(proof, /src\/Certificate\.antt: .*0 rejected, 0 with holes/)
assert.match(proof, /src\/Bytes\.antt: .*0 rejected, 0 with holes/)
assert.match(proof, /src\/Score\.antt: .*0 rejected, 0 with holes/)
console.log("Proved three images, all 128 fusion patterns on seven disagreements, and the 5 to 2 split")
console.log(proof.trim().split("\n").slice(-1)[0])
