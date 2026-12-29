// Hold the original questions fixed. Test the value library and matcher
// independently. Only count calls also replayed in the combined run.
const root = Bun.argv[2]
async function lines(file: string) {
    return (await Bun.file(root + "/" + file).text()).trim().split("\n").filter(Boolean)
}
const id = (s: string) => s.split("\t").slice(0,2).join("")
const all = await lines("wider/calls.tsv")
const calls = new Set(all)
async function subset(name: string) {
    const rows = await lines(name + "/calls.tsv")
    for (const s of rows) if (!calls.has(s)) throw Error(name + " unreplayed " + id(s))
    return new Set(rows.map(id))
}
const values = await subset("values")
const rules = await subset("rules")
const earlier = new Map((await lines("fresh/results.tsv")).slice(1).map(s=>[id(s), s.split("\t")[5]]))
const changes = ["question\tresult\tchange"]
for (const row of (await lines("wider/results.tsv")).slice(1)) {
    const key = id(row), result = row.split("\t")[5], prior = earlier.get(key)
    if (result === "open") throw Error("still open " + key)
    if (prior !== "open") {
        if (prior !== result) throw Error("changed " + key)
        continue
    }
    const change = result === "yes" ? "proof" :
        values.has(key) ? (rules.has(key) ? "either" : "values") :
            rules.has(key) ? "matcher" : "together"
    changes.push([key,result,change].join("\t"))
}
await Bun.write(root + "/causes.tsv", changes.join("\n")+"\n")
