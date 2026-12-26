// The form/done pairs nest when include enters another source file.
// Inputs are kept separate from observations of the resulting world.
import {work,type Then} from "./capture";
export type Node = [string, ...any[]];
export type Form = {
    file:string, line:number, mod:string, expr:Node, thunks:Node[],
    scopes:Node[], bindings:Node[], methods:Node[], includes:Form[], lower?:Node, refresh?:{bindings:Node[],scopes:Node[]}
};
export async function readTrace(then?:Then) {
    const base=then==="base";
    const lines = (await Bun.file(work+"/"+(then??"cold")+".jsonl").text()).trimEnd().split("\n");
    const initial:Node[] = [], scopes:Node[] = [], forms:Form[] = [], stack:Form[] = [];
    let refresh:Form["refresh"];
    for (const line of lines) {
        const r:Node = JSON.parse(line);
        const f = stack.at(-1);
        if (refresh) {
            if (r[0]==="bind") refresh.bindings.push(r);
            else if (r[0]==="scope") refresh.scopes.push(r);
            else throw Error("unexpected endpoint record "+r[0]);
            continue;
        }
        switch (r[0]) {
        case "snapshot":
            if (stack.length) throw Error("snapshot inside form");
            refresh={bindings:[],scopes:[]};
            break;
        case "form":
            const current:Form = {file:r[1],line:r[2],mod:r[3],expr:r[4],scopes:[],thunks:[],bindings:[],methods:[],includes:[]};
            (f ? f.includes : forms).push(current);
            stack.push(current);
            break;
        case "done":
            if (!stack.pop()) throw Error("extra done");
            break;
        case "scope": (f ? f.scopes : scopes).push(r); break;
        case "bind": (f ? f.bindings : initial).push(r); break;
        case "method": f!.methods.push(r); break;
        case "lower":
            if (!f || f.lower) throw Error("unexpected lower callback");
            f.lower=r;
            break;
        case "thunk": f!.thunks.push(r); break;
        default: throw Error("unknown observation "+r[0]);
        }
    }
    if (stack.length || !then && (forms.length!==387 || forms.some(f=>f.file!=="boot.jl")))
        throw Error("incomplete rc1 boot trace");
    if(!refresh?.bindings.length || !refresh.scopes.length) throw Error("missing endpoint");
    forms.at(-1)!.refresh=refresh;
    if (base) {
        const code=forms.filter(f=>f.expr[0]!=="line");
        // The first line marker observes creation of Base. Later line
        // markers must have no effects of their own.
        for(const line of forms.filter(f=>f.expr[0]==="line")) {
            if (line!==forms[0] && (line.bindings.length || line.scopes.length)) throw Error("late line with effects");
            initial.push(...line.bindings);
            scopes.push(...line.scopes);
            if (line.methods.length || line.thunks.length) throw Error("line with code");
        }
        if (code.length!==55 || code.at(-1)?.line!==168 || code.at(-1)?.includes.length!==156) throw Error("incomplete driver");
        return {initial,forms:code,scopes};
    }
    return {initial,forms,scopes};
}
if (import.meta.main) {
    const {initial, forms} = await readTrace();
    console.log(initial.length, "seed records,",forms.length,"forms");
    forms.forEach((f,i)=>{
        console.log(i+1,f.line,f.expr[1],f.thunks.length,f.bindings.length,f.methods.length,
            f.thunks.slice(1).map(t=>t[1]).join(","),f.includes.length);
    });
}
