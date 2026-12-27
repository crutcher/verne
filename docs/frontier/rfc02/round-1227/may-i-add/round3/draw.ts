// Read the four censuses. Keep each addition once, including refusals.
export const releases = ["1.10.11", "1.12.6", "1.13.5", "1.14.0-rc2"];
export const dir = `${process.env.EVAL_WORK}/three`;
export async function draw() {
    let seen = new Set<string>();
    for (const v of releases) {
        const next = new Set<string>();
        const rows = (await Bun.file(`${dir}/${v}.tsv`).text()).trimEnd().split("\n");
        const added: string[] = [];
        for (const line of rows) {
            const [kind, name, sig] = line.split("\t");
            if (kind === "function") {
                next.add(name);
                continue;
            }
            const id = name + "\t" + sig;
            if (seen.has(name) && !seen.has(id) && !next.has(id)) added.push(line);
            next.add(id);
        }
        if (seen.size) {
            const plain = added.filter(s => s.startsWith("plain\t")).sort();
            const other = added.filter(s => s.startsWith("other\t")).sort();
            const chosen = [...plain.slice(0, 40), ...other.slice(0, 3)];
            console.log(v, "added", added.length, "plain", plain.length, "drawn", chosen.length);
            await Bun.write(`${dir}/${v}.draw`, chosen.join("\n") + "\n");
        }
        seen = next;
    }
}
if (import.meta.main) await draw();
