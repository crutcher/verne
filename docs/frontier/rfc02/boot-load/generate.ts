// Turn the cold bindings and lowered forms into data for the definition.
// Nothing observed after a form runs is used to construct its input.
import {join} from "node:path";
import {source,work} from "./capture";
import {seed} from "./seed";
import type {Node, Form} from "./trace";

export const modules = ["Core","Intrinsics","Main"];
function moduleId(s:string) {
    const n = modules.indexOf(s);
    if (n<0) throw Error("unknown module "+s);
    return n;
}
const list = (vs:(string|number)[]) => vs.length ? "[ "+vs.join(", ")+" ]" : "[]";
const text = (s:string) => list([...Buffer.from(s)]);
const pack = (vs:string[]) => vs.reduceRight((xs,x)=>"(S.more "+x+" "+xs+")","S.empty");
const header = `from Prim.Native.Nat use ℕ
from std.Bool use false, true
from std.List use List, [], ◌∷◌
from std.Option use Option, none, some
use julia.State as S
use julia.Known as K
use julia.Names as N
use julia.Fields as F
use julia.Lists as L
use julia.Verbs as V
use cold.Data as D
use cold.Loader as B
`;

export class Generate {
    ids = new Map<string,number>();
    // The numbers that the definition keeps for types of Core until they're made.
    awaited = new Map<string,number>();
    declarations:string[] = [];
    events:string[] = [];
    chunks:string[] = [];
    objects:string[] = [];
    fields:string[] = [];
    // Fresh start names for input objects decrease, so their sorted maps
    // precede the old objects. Reserve start 0 for the task.
    next = 10000000;
    id(s:string,home="Core") {
        const n=this.ids.get(s) ?? (home==="Core" ? this.awaited.get(s) : undefined);
        if (n===undefined) throw Error("unknown type "+s);
        return n;
    }
    variable(v:Node) {
        return "(S.tvar (S.start "+(v[1]+1)+") "+text(v[2])+" "+this.type(v[3])+" "+this.type(v[4])+")";
    }
    type(v:Node):string {
        const [,x,y] = v;
        switch (v[0]) {
        case "t": return "(S.named "+this.id(x,v[3])+" "+pack(y.map(this.val)) +")";
        case "v": return "(S.var "+this.variable(v)+")";
        case "bottom": return "S.bottom";
        case "all": return "(S.every "+this.variable(x)+" "+this.type(y)+")";
        case "union": return "(S.union "+this.type(x)+" "+this.type(y)+")";
        case "va": return y ? "(S.varargs "+this.type(x)+" "+this.val(y)+")" :
            "(S.vararg "+(x ? this.type(x) : "K.Any")+")";
        case "type": case "only": return "(S."+v[0]+" "+this.val(x)+")";
        default: throw Error("unknown type term "+JSON.stringify(v).slice(0,90));
        }
    }
    vector(vs:string[],el="K.Any") {
        const i=this.next-=2;
        this.objects.push("D.vector "+i+" "+el+" "+list(vs));
        return "(D.array "+i+" "+el+")";
    }
    object(t:string,n:number,cells:string[]) {
        const i=--this.next;
        this.objects.push("D.object "+i+" "+t+" "+n+" "+list(cells.map(s=>s?"some "+s:"none")));
        return "(S.ref "+t+" (S.start "+i+"))";
    }
    val = (v:Node):string => {
        const [,x,y] = v;
        const struct = (t:string,...vs:string[])=>"(S.struct K."+t+" "+pack(vs)+")";
        const int = (n:number) => "(S.bits K.Int64 "+n+")";
        switch (v[0]) {
        case "struct": return "(S.struct "+this.type(x)+" "+pack(y.map(this.val))+")";
        case "singleton": return "(S.struct "+this.type(x)+" S.empty)";
        case "opaque":
            if (x[1] === "MethodTable") return this.object("K.MethodTable",48,[]);
            throw Error("opaque "+x[1]);
        case "bits": return "(S.bits "+this.type(x)+" "+BigInt("0x"+y)+")";
        case "module": return "(S.def K.Module "+moduleId(x)+")";
        case "s": return "(S.sym "+text(x)+")";
        case "legacy": return "(S.struct (S.named "+this.id("LegacyLineInfoNode")+" S.empty) "+pack([this.val(x),...[y,v[3]].map(n=>"(S.bits K.Int32 "+(n>>>0)+")")])+")";
        case "array": return this.vector(x.map(this.val));
        case "sv": return struct("SimpleVector",...x.map(this.val));
        case "g": return struct("GlobalRef",this.val(["module",x]),this.val(["s",y]));
        case "ssa": return struct("SSAValue",int(x));
        case "slot": return struct("SlotNumber",int(x));
        case "line": return struct("LineNumberNode",int(x),this.val(y));
        case "q": return struct("QuoteNode",this.val(x));
        case "return": return struct("ReturnNode",...(x ? [this.val(x)] : []));
        case "goto": return struct("GotoNode",int(x));
        case "if": return struct("GotoIfNot",this.val(x),int(y));
        case "newvar": return struct("NewvarNode",struct("SlotNumber",int(x)));
        case "enter": return struct("EnterNode",int(x),...(y?[this.val(y)]:[]));
        case "text":
            const b = [...Buffer.from(x),0];
            return this.object("K.String",b.length,b.map(a=>"(S.bits K.UInt8 "+a+")"));
        case "e": return this.object("K.Expr",16,[this.val(["s",x]),this.vector(y.map(this.val))]);
        case "code": {
            const cells:Record<string,string> = {
                code:this.vector(v[4].map(this.val)),slotnames:this.vector(x.map(this.val),"K.Symbol"),
                nargs:int(y),isva:"(S.bits K.Bool "+v[3]+")"
            };
            return this.object("K.CodeInfo",8*this.fields.length,this.fields.map(f=>cells[f]??""));
        }
        default: return "(S.typ "+this.type(v)+")";
        }
    };
    decl(d:Node,builtin?:string) {
        const [t,s,ns,ts,k,n,cs,as] = d as any[];
        const params = t[1]==="Tuple" ? [] : t[2].map((v:Node)=>this.variable(v));
        const kind="S."+k+(k==="abstract"?"":" "+Math.max(0,n));
        if (ns.length>ts.length) throw Error("missing field types for "+t[1]);
        return "record { name = "+text(t[1])+"; home = "+moduleId(t[3])+"; params = "+list(params)+
            "; super = some "+this.type(s)+"; fields = "+list(ns.map((v:Node)=>text(v[1])))+
            "; types = "+list(ts.slice(0,ns.length).map((v:Node)=>this.type(v)))+
            "; consts = "+list(cs)+"; atomics = "+list(as)+"; kind = "+kind+
            "; builtin = "+(builtin?"some N."+builtin:"none")+" }";
    }
    async initial(initial:Node[]) {
        const known = (await Bun.file(join(import.meta.dir,"../definition/tools/known.txt")).text()).trim().split("\n");
        this.declarations = known.map(()=>"V.vacant");
        known.forEach((name,i)=>this.awaited.set(name.replace(/^Core\./,""),i));
        const catalog=await seed(source+"/src");
        const records = new Map(initial.map(r=>[r[1]+"."+r[2],r]));
        if (records.size!==catalog.length || records.size!==initial.length) throw Error("seed size");
        const builtins = new Map<string,string>();
        for (const r of catalog) {
            if (r.kind==="builtin") builtins.set(r.value,r.name==="==="?"egal":r.name==="<:"?"subtype":r.name.replace(/!$/,""));
            if (r.kind!=="type") continue;
            const i=known.findIndex(name=>name.replace(/^Core\./,"")===r.name);
            this.ids.set(r.name,i>=0 ? i : this.declarations.push("V.vacant")-1);
        }
        const provenance=[];
        for (const r of catalog) {
            const row=records.get(r.module+"."+r.name);
            if (!row || row[3]!== (r.exported?16:0) || row[4]===null)
                throw Error("source and runtime disagree on "+r.module+"."+r.name);
            const [,,,,v,d]=row;
            if (r.kind==="intrinsic" && Number("0x"+v[2])!==Number(r.value)) throw Error("intrinsic "+r.name);
            if (r.kind==="type") {
                if (!d || d[0][1]!==r.name) throw Error("missing declaration "+r.name);
                if (r.name==="CodeInfo") this.fields=d[2].map((f:Node)=>f[1]);
                this.declarations[this.id(r.name)] = this.decl(d,builtins.get(r.name));
            }
            const key=moduleId(r.module)+" "+text(r.name);
            this.events.push("S.means "+key+" (S.constant (some "+this.val(v)+"))");
            if (r.exported) this.events.push("S.exports "+key);
            provenance.push([r.module,r.name,r.kind,r.source,r.exported,r.native,JSON.stringify(v),JSON.stringify(d)].join("\t"));
        }
        await Bun.write(work+"/seed.tsv",["module\tname\tkind\tsource\texported\tnative\tvalue\tdeclaration",...provenance].join("\n")+"\n");
        const objects=this.heap("initial");
        this.chunks.push("abbrev pub initial : S.Image\ninitial = record { heap = "+objects+"; defs = record { types = "+
            this.rows("declarations","S.Decl",this.declarations)+"; modules = "+list(modules.map((s,i)=>"("+text(s)+", "+(i===2?2:0)+")"))+
            "; events = "+this.rows("bindings","S.Event",this.events)+" } }\n");
    }
    rows(key:string,t:string,items:string[]) {
        let rest="[]";
        for(let hi=items.length; hi>0; hi-=40) {
            const name=key+hi;
            this.chunks.push("abbrev "+name+" : List "+t+"\n"+name+" =\n  "+
                items.slice(Math.max(0,hi-40),hi).join(" ∷\n  ")+" ∷ "+rest+"\n");
            rest=name;
        }
        return rest;
    }
    heap(key:string) {
        let rest="[]";
        for(let i=0;i<this.objects.length;i+=24) {
            const name="heap"+key+"_"+i;
            const term=this.objects.slice(i,i+24).reduce((acc,row)=>"(L.join ("+row+")\n  "+acc+")",rest);
            this.chunks.push("abbrev "+name+" : S.Map S.Obj\n"+name+" = "+term+"\n");
            rest=name;
        }
        this.objects=[];
        return rest;
    }
    post_boot(driver:string,base:boolean) {
        const argv=this.vector([this.val(["text",driver])],"K.String");
        const start=base ? ", B.begin_module "+moduleId("Main")+" "+text("Base")+" 0" : "";
        if(base) modules.push("Base");
        return "B.line [ B.post_boot "+this.heap("argv")+" "+argv+start+" ]";
    }
    // The names that rc1 has looked up through a `using`, as questions.
    names(key:string,rows:Node[]) {
        return this.rows(key,"(ℕ × S.Text)",rows.map(([,m,x])=>"("+moduleId(m)+", "+text(x)+")"));
    }
    form(f:Form, index:number) {
        if (f.expr[0]==="close") return "B.closing";
        if (f.includes.length) {
            const child=f.includes[0]!;
            if (f.includes.some(c=>c.mod!==child.mod || c.file!==child.file)) throw Error("mixed files");
            const outer=this.action(f,String(index));
            const host=f.mod==="Base" ? list([
                "(S.system "+text("cwd")+" [], S.bytes "+text(source+"/base")+")",
                "(S.write 1 "+text(child.file)+", S.number "+Buffer.byteLength(child.file)+")",
                "(S.write 1 [ 10 ], S.number 1)",
                "(S.system "+text("flush")+" [ S.number 1 ], S.number 0)"
            ]) : "[]";
            if(f.mod==="Base")
                return "B.opening ("+outer+") "+host+" "+moduleId(child.mod)+" "+text(child.file);
            const body=f.includes.flatMap((c,i)=>c.expr[1]==="module" ? this.namespace(c,index) : [this.action(c,index+"_"+i)]);
            return "B.including ("+outer+") "+host+" "+moduleId(child.mod)+" "+text(child.file)+" "+list(body);
        }
        const actions=f.expr[1]==="module" ? this.namespace(f,index) : [this.action(f,String(index))];
        return "B.line "+list(actions);
    }
    namespace(f:Form,index:number) {
        const queue=f.thunks.slice(), actions:string[]=[];
        const walk=(m:string,node:Node)=>{
            if (node[0]==="line") return;
            if (node[0]==="e" && node[1]==="module") {
                const [,s,b]=node[2], name=s[1];
                if (modules.includes(name)) throw Error("duplicate module "+name);
                modules.push(name);
                const base=node[2][0][2]==="01" && modules.includes("Base") ? moduleId("Base") : 0;
                actions.push("B.begin_module "+moduleId(m)+" "+text(name)+" "+base);
                for(const expr of b[2]) walk(name,expr);
                actions.push("B.end_module "+moduleId(name));
                return;
            }
            if (node[1]==="macrocall" && node[2][0][2]==="@doc") {
                walk(m,node[2].at(-1));
                return;
            }
            if (node[1]==="export") {
                actions.push("B.publish "+moduleId(m)+" "+list(node[2].map((v:Node)=>text(v[1]))));
                return;
            }
            const t=queue.shift();
            if (t?.[1]!==m) throw Error("missing module thunk "+m+" "+node[1]);
            actions.push(this.action({...f,mod:m,expr:["e","thunk",[t[2]]],thunks:[t]},index+"_"+actions.length));
        };
        walk(f.mod,f.expr);
        if (queue.length) throw Error("unconsumed module thunk");
        return actions;
    }
    action(f:Form, index:string):string {
        if (f.expr[1]==="public") return "B.mark_public "+moduleId(f.mod)+" "+list(f.expr[2].map((v:Node)=>text(v[1])));
        if (f.expr[1]==="export")
            return "B.publish "+moduleId(f.mod)+" "+list(f.expr[2].map((v:Node)=>text(v[1])));
        if (f.expr[1]!=="thunk") throw Error("expected thunk at "+f.line);
        const code=f.expr[2][0], nested=f.thunks.slice(1);
        if (JSON.stringify(code)!==JSON.stringify(f.thunks[0]?.[2])) throw Error("changed thunk at "+f.line);
        const arg=(v:Node):string=>{
            switch (v[0]) {
            case "ssa": case "slot": return "(S."+v[0]+" "+v[1]+")";
            case "singleton": {
                // A macro can embed a function created in an earlier file.
                // Resolve its constant binding instead of importing its type number.
                const [,name,args,home]=v[1];
                if (name.startsWith("#") && !args.length)
                    return "(S.global "+moduleId(home)+" "+text(name.slice(1))+")";
                return "(S.lit "+this.val(v)+")";
            }
            case "g": return "(S.global "+moduleId(v[1])+" "+text(v[2])+")";
            case "e": throw Error("nested "+v[1]);
            default: return "(S.lit "+this.val(v[0]==="q"?v[1]:v)+")";
            }
        };
        function lowered():Node {
            const inner=nested.shift();
            if (!inner || inner[1]!==f.mod) throw Error("missing nested lowering at "+f.line);
            return ["q",["e","thunk",[inner[2]]]];
        }
        const rhs=(v:Node):string=>{
            if (v[0]!=="e") return "(S.arg "+arg(v)+")";
            const a=v[2];
            switch (v[1]) {
            case "call": {
                const target=a[0][0]==="ssa" ? code[4][a[0][1]-1] : a[0];
                if (target[0]==="g" && target[1]==="Core" && target[2]==="eval" && a.length===3)
                    return "(S.call "+list([arg(a[0]),arg(a[1]),arg(lowered())])+")";
                return "(S.call "+list(a.map(arg))+")";
            }
            case "thunk": {
                const inner=nested.shift();
                if (!inner || JSON.stringify(inner[2])!==JSON.stringify(a[0])) throw Error("nested thunk mismatch");
                return "(S.ccall (S.lit (S.ptr F.VOID (S.entry N.jl_eval_thunk) 0)) K.Any [ K.Module, K.CodeInfo, K.Int32 ] "+
                    list([arg(["module",f.mod]),arg(a[0]),"(S.lit (S.bits K.Int32 1))"])+")";
            }
            case "new": return "(S.new "+list(a.map(arg))+")";
            case "isdefined": return "(S.isdefined "+arg(a[0])+")";
            // Each quoted tree is allocated afresh by this one-shot input.
            case "copyast": return "(S.arg "+arg(a[0])+")";
            case "foreigncall": {
                const op=a[0][1][1];
                if (op==="jl_module_parent")
                    return "(S.ccall (S.lit (S.ptr F.VOID (S.entry N.jl_module_parent) 0)) (S.named "+this.id("Ref")+
                        " (S.more (S.typ K.Module) S.empty)) [ K.Any ] "+list([arg(a[5])])+")";
                if (op==="jl_set_istopmod")
                    return "(S.ccall (S.lit (S.ptr F.VOID (S.entry N.jl_set_istopmod) 0)) K.Nothing [ K.Any, K.Bool ] "+
                        list(a.slice(5,7).map(arg))+")";
                if (op!=="jl_toplevel_eval_in")
                    throw Error("unexpected top-level ccall "+op);
                // Supply the cold lowerer's answer to eval. Execute that
                // CodeInfo in the current world, including the method installer.
                return "(S.ccall (S.lit (S.ptr F.VOID (S.entry N.jl_toplevel_eval_in) 0)) K.Any [ K.Any, K.Any ] "+
                    list([arg(a[5]),arg(lowered())])+")";
            }
            default: throw Error("rhs "+v[1]);
            }
        };
        const stmt=(v:Node):string=>{
            switch (v[0]) {
            case "if": return "S.gotoifnot "+arg(v[1])+" "+v[2];
            case "goto": return "S.goto "+v[1];
            case "newvar": return "S.newvar "+v[1];
            case "return": return "S.return "+arg(v[1]);
            case "e":
                if (v[1]==="latestworld") return "S.latestworld";
                if (v[1]==="meta") return "S.skip";
                if (v[1]==="=" && v[2][0][0]==="slot") return "S.assign "+v[2][0][1]+" "+rhs(v[2][1]);
            }
            return "S.eval "+rhs(v);
        };
        const stmts=code[4].map(stmt);
        if (nested.length) throw Error("extra nested thunk at "+f.line);
        let callback="";
        if (f.lower) {
            const [,m,expr,world,warn,loc,result]=f.lower;
            const args=[this.val(["module",m]),this.val(expr),"(S.bits K.UInt64 "+world+")",
                "(S.bits K.Int32 "+warn+")",this.val(loc)];
            callback=" "+list(args)+" "+this.val(result);
        }
        const heap=this.heap("form"+index);
        const body="body"+index;
        this.chunks.push("abbrev "+body+" : S.Body\n"+body+" = record { name = "+text("top-level scope")+
            "; home = "+moduleId(f.mod)+"; file = "+text(f.file)+"; slots = "+list(code[1].map((v:Node)=>text(v[1])))+
            "; nargs = 0; isva = false; statics = []; lines = []; code = "+this.rows("code"+index+"_", "S.Stmt", stmts)+" }\n");
        return (callback?"B.lower ":"B.thunk ")+heap+" "+body+callback;
    }
    source() { return header+"\n"+this.chunks.join("\n"); }
}
// Native entry points have no Julia body to insert. Check the link
// between the observed singleton type and the definition's dispatch tag.
// Keep the two special C methods visible in the same inventory.
export async function native(defs:any[]) {
    const code=await Bun.file(join(import.meta.dir,"../definition/src/Names.antt")).text();
    const names=new Map([...code.matchAll(/^builtin_name (\w+) = bytes "([^"]+)"/gm)].map(m=>[m[1],m[2]]));
    const order=code.match(/intrinsics = \[([^\]]+)\]/)![1]!.trim().split(/,\s*/);
    const byName=new Map(defs[0].map((d:any)=>[Buffer.from(d[0].map(Number)).toString(),d[9]]));
    const rows=["name\trc1\tdefinition"];
    for(const r of await seed(source+"/src")) {
        if(r.kind==="intrinsic" && order[Number(r.value)]!==r.name) throw Error("intrinsic order "+r.name);
        if(r.native==="-") continue;
        let dispatch;
        if (r.kind==="builtin") {
            const builtin=byName.get(r.value) as any;
            if (builtin?.[0]!=="some" || names.get(builtin[1][0])!==r.name) throw Error("builtin "+r.name);
            dispatch="Builtin."+builtin[1][0];
        } else if (r.name==="IntrinsicFunction") dispatch="Intrinsics.intrinsic_of";
        else if (r.name==="OpaqueClosure") dispatch="no call row";
        else throw Error("native "+r.name);
        rows.push([r.name,r.native,dispatch].join("\t"));
    }
    await Bun.write(work+"/native.tsv",rows.join("\n")+"\n");
}
