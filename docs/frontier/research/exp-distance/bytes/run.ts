// Read the three loaded methods and run Julia's own accuracy test on each. Compare both with src/Image.antt.
import {strict as assert} from "node:assert"
import {mkdtempSync} from "node:fs"
import {here, julia, run, work, type Target} from "../setup.ts"
const dir = mkdtempSync(work() + "/images-")
let text = `-- Three snapshots of Julia's exp. Fetch bytes from left to right.
-- Table and literal offsets count bytes back from the method entry.
from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌

abbrev pub Image : Type 0
Image = ℕ × ℕ × ℕ × List (ℕ × ℕ)
`
const samples: BigUint64Array[] = []
for (const name of ["rc1", "rc2", "host"] as Target[]) {
    const out = dir + "/" + name
    const image = run([...julia(name), "bytes/snapshot.jl", name, out])
    const printed = run([...julia(name), "-e", "println(exp(parse(Float64,ARGS[1])))", "0.3668358146773585"])
    assert.equal(printed, name === "host" ? "1.4431609538157721\n" : "1.4431609538157724\n")
    console.log(name.padEnd(4), "exp(0.3668358146773585) =", printed.trim())
    text += "\nabbrev pub " + name + " : Image\n" + image
    samples.push(new BigUint64Array(await Bun.file(out).arrayBuffer()))
}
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
console.log(pinned.length / 2, "inputs of Julia's accuracy test pass in each. rc1 and rc2 agree on all, host differs on", gaps.length)
text += "\n-- Input, pinned result, host result.\nabbrev pub gaps : List (ℕ × ℕ × ℕ)\ngaps = [\n" +
        gaps.join(",\n") + " ]\n"
const file = here + "/src/Image.antt"
if (Bun.argv.includes("--write")) await Bun.write(file, text)
assert.equal(await Bun.file(file).text(), text, "The images or test results have changed")
console.log("the three loaded methods and the inputs that differ are those of src/Image.antt")
