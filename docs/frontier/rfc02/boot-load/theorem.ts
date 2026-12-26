// The normal form gives concrete declarations and events. The checker
// proves equality for the entire Defs, including code bodies and identities.
import {work} from "./capture";
import {Generate} from "./generate";
import type {Node} from "./trace";

function term(x:any):string {
    if (typeof x==="string" && /^\d+$/.test(x)) return x;
    if (!Array.isArray(x)) throw Error("bad constructor "+x);
    if (!x.length) return "[]";
    if (typeof x[0]==="string" && !/^\d+$/.test(x[0])) {
        const [head,...args]=x;
        if (head==="adds") return "(S.adds "+record("sig name home body generator object table",args[0])+")";
        if (head==="some" && Array.isArray(args[0]?.[0]) && args[0].length===9)
            return "(some "+record("name code slots nargs isva statics home file lines",args[0])+")";
        if (head==="entry") return "(S.entry (N."+[args[0][0], ...args[0].slice(1).map(term)].join(" ")+"))";
        if (["some","none","false","true"].includes(head)) return "("+[head,...args.map(term)].join(" ")+")";
        return "(S."+[head,...args.map(term)].join(" ")+")";
    }
    return "[ "+x.map(term).join(", ")+" ]";
}
function record(fields:string,values:any[]) {
    const names=fields.split(" ");
    if (values.length!==names.length) throw Error(fields);
    return "record { "+names.map((k,i)=>k+" = "+(k==="builtin" && values[i][0]==="some" ? "some N."+values[i][1][0] : term(values[i]))).join("; ")+" }";
}
export function theorem(rows:Node[]) {
    const g=new Generate();
    const ts:string[]=[], es:string[]=[], ms:string[]=[];
    let moves=0;
    const afterHooks=rows.length>387;
    for(const [index,n,end,,[types,mods,events]] of rows) {
        // The post-boot transition replaces all immediate declarations.
        if (Number(index)===388) ts.length=0;
        if (end[1]?.[0]!=="returned") throw Error("need a successful prefix");
        moves+=Number(n);
        for (const [x,m] of mods) ms.push("("+term(x)+", "+m+")");
        for(const d of types) ts.push(record("name home params super fields types consts atomics kind builtin",d));
        for(const e of events) es.push(term(e));
    }
    const declarations=g.rows("types","S.Decl",ts),events=g.rows("events","S.Event",es);
    const start=afterHooks ? "(record Seed.initial.defs { types = [] })" : "Seed.initial.defs";
    return g.source().replace(/^from Prim.Native.Nat.*$/m,"").replace(/^use (?:julia.Known|julia.Fields|julia.Lists).*$/gm,"")
        .replace("use cold.Data as D",`from std.Path use refl, ◌≡◌
from julia.Verbs use more
from julia.Lists use upto
use cold.Seed as Seed
use cold.Run as Run`)+`
abbrev pub world : S.Defs
world = more ${declarations} ${ms.length ? "[ "+ms.join(", ")+" ]" : "[]"} ${events} ${start}

pub cold_load : B.conclusion (B.load 5000 (upto ${rows.length} Run.forms) (B.start_at Seed.initial)) ≡ (${rows.length}, ${moves}, true, world)
cold_load = refl
`;
}
if (import.meta.main) {
    const [,rows]=await Bun.file(work+"/actual.json").json();
    await Bun.write(work+"/project/src/Theorem.antt",theorem(rows.slice(0,Number(Bun.argv[2]??100))));
}
