// Generate the mutual history proof from Value and Values. Each recursive
// field has a source result and history. The machine pairs those lazily.
// Append these declarations to Tabulate.antt, which supplies the row rule.
import type { Ctor } from "../one-evaluator/gen/core"
import { group, ids, rels, type Model } from "./model"

export function tabulate({groups, data, head, tail}: Model["core"]) {
    const ds = ["Value", "Values"].map(d => '"Rattle.base.specs.'+d+'"')
    if (groups.get(ds[0])?.join() !== ds.join()) throw Error("Changed group for Value")
    const out: string[] = ["", "-- The two sorts share one fixed point and one constructor numbering."]
    const result = ["R", "T"], fun = ["f", "g"], proof = ["p", "q"]
    const rows = ds.flatMap((d,s) => (data.get(d) as Ctor[]).map(c => {
        const ctor = "B."+tail(c.key)
        const vs = ids(c.fields.length, "v"), pat = group([ctor, ...vs])
        const kids = c.fields.flatMap((t,i) => {
            const sort = ds.indexOf(head(t))
            return sort < 0 ? [] : [{i,sort,v:vs[i]}]
        })
        return {s, pat, kids}
    }))
    for (const d of ds.map(tail)) {
        out.push("", "abbrev pub Children"+d+" : (R T : Type 0) → B."+d+" → Type 0",
            "Children"+d+" R T = B."+d+".Below (λ _. R) (λ _. T)")
    }
    out.push("", "mod _ (R T : Ty) where", "  abbrev mutual")
    const children = (d:string) => "Children"+d+" (El R) (El T) x"
    for (const [s,d] of ds.map(tail).entries()) {
        out.push("    below"+d+" : (x : B."+d+") → "+children(d)+" → V → Type 0")
        for (const {pat,kids} of rows.filter(r => r.s===s)) {
            const parts = kids.map(({v,sort},j) => "(Later (Times (Rep "+result[sort]+" h."+(2*j)+
                ") (below"+tail(ds[sort])+" "+v+" h."+(2*j+1)+")))")
            out.push("    below"+d+" "+pat+" h = "+rels(parts))
        }
    }
    for (const d of ds.map(tail)) {
        out.push("", "  abbrev pub history"+d+" : Ty",
            "  history"+d+" = dataT ((x : B."+d+") × "+children(d)+")",
            "      (λ z. Times (Rep tRattle_base_specs_"+d+" z.0) (below"+d+" z.0 z.1))")
    }
    out.push("", "  mod _ (f : El historyValue → El R) (g : El historyValues → El T) where")
    for (const [i,d] of ds.map(tail).entries()) {
        // Each sort receives all its sibling callbacks before its own.
        const fs = i ? ["f","g"] : ["g","f"]
        out.push("    abbrev levels"+d+" : (x : B."+d+") → "+children(d),
            "    levels"+d+" = B."+d+".below (λ _. El R) (λ _. El T)"+fs.map(k=>" (λ x h. "+k+" (x, h))").join(""))
    }
    // Number the callbacks in source order. At entry, access 0 holds
    // the node, access 1 the Values callback and access 2 the Value one.
    const raw = "(second (rightE h))"
    const wrap = (n:number, op:string, arg:string) => ("("+op+" ").repeat(n)+arg+")".repeat(n)
    const field = (i:number) => "(seq "+"(seq ".repeat(i+1)+"raw"+" right)".repeat(i+1)+" left)"
    const arms = rows.map(({s,kids}) => {
        const xs = kids.map(({i})=>"(later (applied left "+field(i)+"))")
        const spine = xs.reduceRight((r,x)=>"(fork "+x+" "+r+")","(lit 0)")
        return "row (seq right (access "+(2-s)+")) "+spine
    })
    out.push("", "abbrev valueRows : List Code", "valueRows = [ "+arms.join(",\n    ")+" ]",
        "", "abbrev valueBody : Code", "valueBody = fix (test (seq raw left) (cases valueRows))",
        "", "mod _ (R T : Ty) (f : El (historyValue R T) → El R) (g : El (historyValues R T) → El T)",
        "    (e a b : V) (p : Rep (arr (historyValue R T) R) f a) (q : Rep (arr (historyValues R T) T) g b) where",
        "  mutual")
    for (const [s,d] of ds.map(tail).entries()) {
        const levels = (x:string) => "(levels"+d+" R T f g "+x+")"
        const hist = (x:string) => "("+x+", "+levels(x)+")"
        out.push("    pub go"+d+" : (x : B."+d+") (y : V) → Rep tRattle_base_specs_"+d+" x y →",
            "        Eval valueBody (pair (pair (pair e a) b) y)",
            "          (Times (Rep "+result[s]+" ("+fun[s]+" "+hist("x")+")) (below"+d+" R T x "+levels("x")+"))")
        for (const [j,{pat,kids,s:sort}] of rows.entries()) {
            if (sort!==s) continue
            const parts = kids.map(({i,sort,v}) => {
                const child = "(atL "+wrap(i+1,"atR",raw)+")"
                return "(laterE (nextE "+child+" (go"+tail(ds[sort])+" "+v+")))"
            })
            const spine = parts.reduceRight((r,x)=>"(make "+x+" "+r+")","(litE refl)")
            const at = wrap(2-s, "behind", "(pick ("+proof[s]+" "+hist(pat)+"))")
            out.push("    go"+d+" "+pat+" y h = fixE (testE (atL "+raw+") (armE valueRows "+j+" tt",
                "        (rowE (second "+at+") "+raw+" "+spine+")))")
        }
    }
    out.push("", "abbrev pub tabulateValue : {G R T : Ty} → Term G",
        "    (arr (arr (historyValue R T) R) (arr (arr (historyValues R T) T) (arr tRattle_base_specs_Value R)))",
        "tabulateValue {G} {R} {T} = record {",
        "  code = lam (lam (lam (seq valueBody left)));",
        "  mean = λ env f g. B.Value.rec_below (λ _. El R) (λ _. El T) (λ x h. g (x, h)) (λ x h. f (x, h));",
        "  ok = λ env e u. lamE (λ f a p. callE (lamE (λ g b q. callE (lamE (λ x y h.",
        "      callE (atL (goValue R T f g e a b p q x y h)))))));",
        "}", "")
    return out.join("\n")
}
