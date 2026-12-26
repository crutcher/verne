// A method's code, from rc1 (observe.c prints the installed Method) and from the definition (a Body), written alike.
// Not here: lines, which the definition doesn't keep, and statements without a meaning, which rc1 replaces by `nothing`.
import {join} from "node:path";
type Node=any[];
type Read={val:(v:any)=>any, type:(t:any)=>any, text:(xs:string[])=>string, modules:string[]};

const source=await Bun.file(join(import.meta.dir,"../definition/src/Names.antt")).text();
const foreign=new Map([...source.matchAll(/^name_of (\w+) = bytes "([^"]+)"/gm)].map(m=>[m[1]!,m[2]!]));
const none=new Set(["meta","inbounds","loopinfo","gc_preserve_end","code_coverage_effect","aliasscope","popaliasscope"]);
const skip=["nothing"];
// rc1 evaluates `Core.tuple` of quoted constants while it installs a method (method.c:327–353).
function tuple(args:Node[]):Node {
    const vs=args.slice(1);
    if (JSON.stringify(args[0])!=='["g","Core","tuple"]' || !vs.every(a=>a[0]==="lit" && a[1][0]==="s")) return ["call",args];
    const t=["t","Tuple",vs.map(()=>["t","Symbol",[],"Core"]),"Core"];
    return ["arg",["lit",vs.length ? ["struct",t,vs.map(a=>a[1])] : ["singleton",t]]];
}
const nothing=(v:Node)=>v[0]==="singleton" && v[1][1]==="Nothing";

// ---- rc1
function arg(v:Node):Node {
    switch (v[0]) {
    case "slot": case "ssa": case "g": return v;
    case "q": return ["lit",v[1]];
    case "e": if (v[1]==="static_parameter") return ["static",v[2][0][2] ? Number("0x"+v[2][0][2]) : v[2][0]];
    }
    return ["lit",v];
}
function c_name(v:Node):Node {
    if (v[0]==="e") return c_name(v[2][0]);
    if (v[0]==="q") return c_name(v[1]);
    if (v[0]==="struct") return c_name(v[2][0]);
    return v[0]==="s" ? ["c",v[1]] : arg(v);
}
function rhs(v:Node):Node {
    if (v[0]!=="e" || v[1]==="static_parameter") return ["arg",arg(v)];
    const [,head,a]=v;
    switch (head) {
    case "foreigncall": {
        const types=a[2][1];
        return ["ccall",c_name(a[0]),a[1],types,a.slice(5,5+types.length).map(arg)];
    }
    case "foreignglobal": return ["arg",c_name(a[0])];
    case "isdefined": case "copyast": return [head,arg(a[0])];
    case "the_exception": case "boundscheck": return [head];
    case "gc_preserve_begin": return ["preserve",a.map(arg)];
    case "new_opaque_closure": return ["closure",a.map(arg)];
    case "splatnew": return [head,arg(a[0]),arg(a[1])];
    case "call": return tuple(a.map(arg));
    case "new": case "cfunction": return [head,a.map(arg)];
    }
    return ["unknown",v];
}
function statement(v:Node):Node {
    switch (v[0]) {
    case "goto": return v;
    case "if": return ["gotoifnot",arg(v[1]),v[2]];
    case "return": return v.length>1 && v[1] ? ["return",arg(v[1])] : ["unreachable"];
    case "enter": return ["enter",v[1],v[2] ? arg(v[2]) : null];
    case "newvar": return v;
    case "line": return skip;
    case "e":
        if (none.has(v[1])) return skip;
        if (v[1]==="latestworld") return ["latestworld"];
        if (v[1]==="=") return ["assign",v[2][0][1],rhs(v[2][1])];
        if (v[1]==="leave") return ["leave",v[2].filter((x:Node)=>!nothing(x)).length];
        if (v[1]==="pop_exception") return ["pop_exception",v[2][0][1]];
        if (v[1]==="return") return ["return",arg(v[2][0])];
    }
    return nothing(v) ? skip : ["eval",rhs(v)];
}
export function fromMethod(code:Node|null) {
    if (!code) return null;
    const [,slots,nargs,isva,stmts]=code;
    return [slots.map((s:Node)=>s[1]),nargs,isva,stmts.map(statement)];
}

// ---- the definition
export function fromBody(body:any,{val,type,text,modules}:Read) {
    if (body[0]==="none") return null;
    const [,code,slots,nargs,isva]=body[1];
    function arg(a:Node):Node {
        switch (a[0]) {
        case "slot": case "ssa": case "static": return [a[0],Number(a[1])];
        case "global": return ["g",modules[a[1]],text(a[2])];
        }
        const v=a[1];
        if (v[0]==="ptr" && v[2][0]==="entry") {
            const x=v[2][1];
            return ["c",x[0]==="other" ? text(x[1]) : foreign.get(x[0])];
        }
        return ["lit",val(v)];
    }
    function rhs(r:Node):Node {
        switch (r[0]) {
        case "ccall": return ["ccall",arg(r[1]),type(r[2]),r[3].map(type),r[4].map(arg)];
        case "arg": case "isdefined": case "copyast": return [r[0],arg(r[1])];
        case "splatnew": return [r[0],arg(r[1]),arg(r[2])];
        case "the_exception": case "boundscheck": return [r[0]];
        }
        return r[0]==="call" ? tuple(r[1].map(arg)) : [r[0],r[1].map(arg)];
    }
    function statement(s:Node):Node {
        switch (s[0]) {
        case "eval": {
            const r=rhs(s[1]);
            return r[0]==="arg" && r[1][0]==="lit" && nothing(r[1][1]) ? skip : ["eval",r];
        }
        case "assign": return ["assign",Number(s[1]),rhs(s[2])];
        case "gotoifnot": return ["gotoifnot",arg(s[1]),Number(s[2])];
        case "return": return ["return",arg(s[1])];
        case "enter": return ["enter",Number(s[1]),s[2][0]==="some" ? arg(s[2][1]) : null];
        case "skip": return skip;
        case "latestworld": return ["latestworld"];
        }
        return [s[0],Number(s[1])];
    }
    return [slots.map(text),Number(nargs),Number(isva[0]==="true"),code.map(statement)];
}
