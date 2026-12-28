// Copy eight proof modules of the folders above for the image of f, V... from D.... The one change: a sum isn't handed back, it goes on to
// the comparison. AnTT checks the copies like the rest, so a mistake here can't make a theorem.
import {copyFileSync, readFileSync, writeFileSync} from "node:fs"
import {join} from "node:path"

const dir = process.argv[2]
const copies = ["Single", "Interval", "Pair", "Route", "Quick", "Leaf", "Tree", "Whole"]
const renamed = new Set([...copies, "World"])
for (const name of copies) {
    const input = readFileSync(join(dir, "D" + name + ".antt"), "utf8")
    let proof = input.replace(/openbase\.D(\w+)/g,
        (match, m) => renamed.has(m) ? "openbase.V" + m : match)
    if (name === "Whole") {
        function change(from: string, to: string) {
            if (!proof.includes(from)) throw new Error("Missing in DWhole " + from)
            proof = proof.replaceAll(from, to)
        }
        change("from openbase.DVector use number\n", "")
        change("(number ", "(observe ")
        change("record Routes (e", "record Routes (observe : ℕ → Val) (e")
        change("mod _ (e : Entry) (g", "mod _ (observe : ℕ → Val) (e : Entry) (g")
        change("(r : Routes e", "(r : Routes observe e")
    }
    writeFileSync(join(dir, "V" + name + ".antt"), proof)
}
copyFileSync(join(import.meta.dir, "Observe.antt"), join(dir, "Observe.antt"))
