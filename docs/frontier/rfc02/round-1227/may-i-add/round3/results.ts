// Join on both the function and the full signature. Refuse partial runs.
import { releases } from "./draw";

async function rows(path: string) {
    return (await Bun.file(path).text()).trimEnd().split("\n").map(line => line.split("\t"));
}

export async function results(tmp: string) {
    const keys = ["result", "owned", "everyone", "applicability", "reason", "unrestricted witness"];
    const output = [["from", "to", "function", "addition", "file", "line", "earlier names",
        ...keys.map(k => "first " + k), ...keys.map(k => "last " + k)]];
    const counts = keys.slice(0,3).map(() => ({safe: 0, break: 0, "?": 0}));
    let available = 0, agree = 0;
    for (const [i, v] of releases.slice(1).entries()) {
        const first = await rows(`${tmp}/${v}.earlier`);
        const last = (await rows(`${tmp}/${v}.out`)).slice(1);
        for (const [kind, name, sig, , file, line] of await rows(`draw/${v}.draw`)) {
            const end = last.shift();
            const start = kind === "plain" ? first.shift() : undefined;
            if (!end || end[0] !== v || end[1] !== name || end[2] !== sig || end.length !== 9 ||
                (kind === "plain" && (!start || start[0] !== releases[i] || start[1] !== name ||
                    start[2] !== sig || start.length !== 10))) throw Error("Missing or wrong row " + sig);
            const before = start?.slice(4) ?? keys.map(() => "-");
            const after = end.slice(3);
            for (const [j, count] of counts.entries()) {
                if (!Object.hasOwn(count, after[j])) throw Error("Invalid verdict");
                count[after[j] as keyof typeof count]++;
            }
            if (start?.[3] === "absent row") {
                available++;
                if (after.slice(0,3).join() === before.slice(0,3).join()) agree++;
            }
            output.push([releases[i], v, name, sig, file, line, start?.[3] ?? "control", ...before, ...after]);
        }
        if (last.length || first.length) throw Error("Surplus rows " + v);
    }
    counts.forEach((count, j) => console.log(keys[j], count));
    console.log("same three verdicts in both orders", agree, "of", available);
    return output.map(r => r.join("\t")).join("\n") + "\n";
}
if (import.meta.main) await Bun.write(process.argv[3], await results(process.argv[2]));
