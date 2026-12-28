// Check each distinct dispatch question against the method rc1 returned.
// The generated propositions sit beside the image so that the type names
// mean exactly what they mean in the method signatures.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const cold = args.includes("--no-cache");
const dirs = args.filter(k => k !== "--no-cache").map(k => resolve(k));
if (!dirs.length) throw new Error("Pass the output directory printed by run.ts");
const scratch = process.env.EVAL_WORK;
if (!scratch) throw new Error("Set EVAL_WORK to the scratch folder");
const base = join(scratch, "theorems");
mkdirSync(base, { recursive: true });
const home = process.env.HOME!;
const antt = process.env.ANTT ?? join(home, ".local/share/rattle-toolchains/3237c149/antt");
const rattle = process.env.RATTLE ?? join(home, "src/crutcher/rattle");
const std = join(rattle,"antt/lib");
const semantics = join(rattle,"rattle/logic/semantics");
const work = mkdtempSync(join(base,"winners."));
console.log(work);
const julia = join(work,"definition");
const own = join(work,"audit");
mkdirSync(join(own,"src"), {recursive:true});
cpSync(resolve(import.meta.dir, "../../src"), join(julia,"src"), {recursive:true});
for (const [path,name,add] of [[julia,"julia",{}],[own,"audit",{julia}]] as const) {
    const mounts = { std, native:join(std,"native"), text:join(std,"native-text"),
        RattleIeee:join(semantics,"ieee"), RattleIntegers:join(semantics,"integers"), ...add };
    writeFileSync(join(path,"antt-project.json"), JSON.stringify({name,mounts,"native-extensions":["nat","char","string"]}));
}

const imports = [
    "from std.Path use refl, ◌≡◌",
    "from julia.Rows use runs, holds",
    "use julia.Types as Values",
    "use julia.Choice as Dispatch",
    "use julia.Lists as Lists",
    "",
].join("\n");
const decision = [
    "",
    "-- Every method has an event number smaller than the length. The",
    "-- sentinel for any other result can never prove one of these claims.",
    "abbrev selectedEvent : List Ty → ℕ",
    "selectedEvent ts = let d = image.defs in let w = Lists.len d.events in",
    "  elim (Dispatch.choose d w ts) [ runs i _ ↦ i | _ ↦ w ]",
    "",
].join("\n");
const read = (file:string) => readFileSync(file,"utf8");
// Two signatures intersect the fixed one-dimensional constructors in
// these images. Write boot.jl's signatures as data. Reuse the image's
// names for the two independent, unbounded variables T and N.
function overlap(image:string, cells:string[], method:string, i:number) {
    if (cells[7] === "0") return "";
    const flat = "Array@boot.jl:826 Tuple{Type{Array{T, N}}, UndefInitializer, Vararg{Int64, N}} where {T, N}";
    const tuple = "Array@boot.jl:833 Tuple{Type{Array{T, N}}, UndefInitializer, NTuple{N, Int64}} where {T, N}";
    const omission = cells[12];
    if (omission !== flat && omission !== tuple) throw new Error("Review omitted match "+omission);
    const bound = image.match(/Array‹baseext·jl:22› = record \{\n  sig = every (T#\d+) \(every (N#\d+) /);
    if (!bound) throw new Error("No T and N for "+omission);
    const [, t, n] = bound;
    for (const v of [t,n]) if (!image.includes(v+" = tvar (start "+v.slice(2)+") '"+v[0]+"' bottom Any\n")) {
        throw new Error("Unexpected bounds for "+v);
    }
    const varied = "(varargs Int64 (typ (var "+n+")))";
    const dims = omission === flat ? varied : "(named Tuple′ (Values.pack [ typ "+varied+" ]))";
    const array = "(named Array′ (Values.pack [ typ (var "+t+"), typ (var "+n+") ]))";
    return [
        "", "-- " + omission,
        "abbrev rival"+i+" : Ty",
        "rival"+i+" = every "+t+" (every "+n+" (named Tuple′ (Values.pack [",
        "  typ (type (typ "+array+")), typ UndefInitializer, typ "+dims+" ])))",
        "", "wins"+i+" : Dispatch.beats (Dispatch.ask Dispatch.PATIENCE image.defs) image.defs "+method+".sig rival"+i+" ≡ holds",
        "wins"+i+" = refl", ""
    ].join("\n");
}
const batches = new Map<string,string>();
for (const dir of dirs) {
    for (const row of read(join(dir,"calls.tsv")).trimEnd().split("\n").slice(1)) {
        const batch = row.split("\t")[0];
        batches.set(batch,join(dir,batch));
    }
}
let lib = "", total = 0;
// Count each (image, tuple) once. The two hit counts are dynamic.
const metrics = ["tuples", "probe_only", "entry_hits", "probe_hits", "old", "omitted", "applicable", "omitted_applicable", "omitted_winner", "ambiguous_with_omission"];
const rows = new Map<string, number[]>();
function add(group: string, line: string) {
    const values = line.split("\t").slice(2,10).map(Number);
    if (values.length !== 8 || values.some(x => !Number.isSafeInteger(x))) throw new Error(line);
    const totals = rows.get(group) ?? metrics.map(() => 0);
    [1, Number(values[0]===0), ...values].forEach((n,i) => totals[i] += n);
    rows.set(group,totals);
}
for (const [batch,path] of batches) {
    for (const line of read(join(path,"calls.tsv")).trimEnd().split("\n").slice(1)) {
        add(batch,line);
        add("ALL",line);
        const callee = line.split("\t")[11];
        if (["typeof(==)", "typeof(convert)", "typeof(show)"].includes(callee)) add(callee,line);
    }
}
const summary = [["group", ...metrics].join("\t"), ...[...rows].map(([k,v])=>[k,...v].join("\t"))].join("\n");
writeFileSync(join(work,"summary.tsv"),summary+"\n");
console.log(summary);
for (const [batch,path] of batches) {
    if (!/^[A-Za-z0-9]+$/.test(batch)) throw new Error(batch);
    const source = batch.startsWith("Frozen") ? "Batch1" : batch === "BlindFolds" ? "BatchFolds" : batch === "FirstScans" ? "Scans" : batch;
    const image = read(join(path,"src",source+".antt"));
    const events = new Map([...image.matchAll(/^  adds (\S+?),?  -- (\d+)$/gm)].map(m => [m[1],Number(m[2])]));
    const held = new Map(read(join(path,"held.tsv")).trimEnd().split("\n").slice(1).map(s => {
        const cells = s.split("\t");
        return [cells[1],cells[3]];
    }));
    if (events.size !== held.size || !events.size) throw new Error("Check method list for "+batch);
    const lookups = read(join(path,"lookups.tsv")).trimEnd().split("\n");
    const calls = read(join(path,"calls.tsv")).trimEnd().split("\n").slice(1);
    if (lookups.length !== calls.length || !calls.length) throw new Error("Check call list for "+batch);
    const guarded = image.includes("abbrev pub exclusions : Rv.Index");
    if (!guarded) throw Error("Missing method guard in " + batch);
    const extra = decision.replaceAll("selectedEvent","guardedEvent")
        .replace("Dispatch.choose d w ts", "(Rv.checked d without_method exclusions).choose d w ts");
    const proofs = lookups.map((line,i) => {
        const [tt, method, types] = line.split("\t");
        const event = events.get(method);
        const cells = calls[i].split("\t");
        if (event === undefined || cells[1] !== tt || cells[10] !== held.get(method)) {
            throw new Error("Missing or inconsistent winner in "+batch+" for "+tt);
        }
        return "\nchoice"+i+" : selectedEvent [ "+types+" ] ≡ "+event+"\nchoice"+i+" = refl\n" +
            "\nguard"+i+" : guardedEvent [ "+types+" ] ≡ "+event+"\nguard"+i+" = refl\n" +
            overlap(image,cells,method,i);
    });
    lib += "pub mod "+batch+"\n";
    writeFileSync(join(own,"src",batch+".antt"), imports+image+decision+extra+proofs.join(""));
    total += proofs.length;
}
if (!total) throw new Error("No calls");
writeFileSync(join(own,"src","Lib.antt"), lib);
const check = Bun.spawnSync(["nice", "-n","19", antt, "check", "-j", "1", "--process-memory", "1760MiB",
    ...(cold ? ["--no-cache"] : []), "src"], { cwd: own });
const output = check.stdout.toString()+check.stderr.toString();
writeFileSync(join(work,"check.log"),output);
if (check.exitCode !== 0) throw new Error(output.slice(0,2400));
console.log(output.trim().split("\n").at(-1));
console.log(total+" choices across "+batches.size+" images");
