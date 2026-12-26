// Compare environments after each form. Type numbers and allocation
// identities are local to a run. Use module/name and binder order instead.

import type {Node,Form} from "./trace";
import {fromBody,fromMethod} from "./bodies";

const key = (v:any) => JSON.stringify(v);
const text = (xs:string[]) => Buffer.from(xs.map(Number)).toString();
const order = (a:any,b:any) => key(a).localeCompare(key(b));
function alpha(x:any) {
    const vars=new Map<string,number>();
    function visit(y:any):any {
        if (!Array.isArray(y)) return y;
        if (y[0]==="v") {
            const id=key(y[1]);
            if (!vars.has(id)) vars.set(id,vars.size);
            return ["v",vars.get(id),...y.slice(2).map(visit)];
        }
        return y.map(visit);
    }
    return visit(x);
}

class View {
    scopes=new Map<string,any>();
    names=new Map<string,any>();
    publicOnly=new Map<string,boolean>();
    exports=new Map<string,boolean>();
    types=new Map<string,any>();
    methods=new Map<number,any>();
    bodies=new Map<number,[string,string]>();
    // rc1 fills these when somebody asks for the name. So they're compared at the two ends only.
    implicit=new Map<string,any>();
    addMethod(id:number,[mod,name,sig,n,va,file,generated,code]:any[]) {
        const all=alpha([mod,name,sig,n,va,file,generated,code]);
        this.methods.set(id,all.slice(0,6));
        this.bodies.set(id,[mod+"."+name+" "+key(all[2]),key(all.slice(6))]);
    }
    addDecl(d:any[]) {
        const [t,s,ns,ts,k,n,cs,as,hint,maxMethods]=d;
        const fields=ns.map((v:Node)=>v[1]);
        const params=t[1]==="Tuple" ? [] : t[2];
        this.types.set(t[3]+"."+t[1],alpha([params,s,fields,ts.slice(0,fields.length),k,k==="abstract"?0:Math.max(0,n),cs,as,hint,maxMethods]));
    }
    reference(rows:Node[],methods:Node[],scopes:Node[]) {
        for(const [,m,parent,top,uses] of scopes) this.scopes.set(m,[parent,top,uses]);
        for(const [_,m,x,flags,v,d,current,published,live] of rows) {
            const name=m+"."+x,k=flags&15;
            if (published && !(flags&16)) this.publicOnly.set(name,true);
            else this.publicOnly.delete(name);
            if (flags&16) this.exports.set(name,true);
            else this.exports.delete(name);
            this.implicit.delete(name);
            if (live && [3,4,7,9].includes(k)) this.implicit.set(name,[k,alpha(k===3 || k===4 ? v : null)]);
            if (k===9 || k===3 || k===4) continue;
            if ([0,1,11].includes(k)) {
                this.names.set(name,alpha(v));
                if (d && d[0][1]===x) this.addDecl(d);
            } else if (k===2) this.names.set(name,["variable",v,current]);
            else if (k===5 || k===6) this.names.set(name,["imported",v[1][1],v[1][2],k===6]);
            else this.names.set(name,["partition",k,v]);
        }
        for(const [,m,name,sig,n,va,file,,generated,code] of methods)
            this.addMethod(this.methods.size,[m,name,sig,n,va,file,generated,fromMethod(code)]);
    }
    tables() {
        const byName=new Map<string,any[]>();
        for(const sig of this.methods.values()) {
            const name=sig[0]+"."+sig[1];
            if (!byName.has(name)) byName.set(name,[]);
            byName.get(name)!.push(sig);
        }
        for(const methods of byName.values()) methods.sort(order);
        return {modules:this.scopes,names:this.names,exports:this.exports,public:this.publicOnly,types:this.types,methods:byName,bodies:new Map(this.bodies.values())};
    }
}

class Actual extends View {
    modules:string[]=[];
    primary="Core";
    objects=new Map<string,any>();
    arrays=new Map<string,any>();
    hints=new Map<number,any>();
    variables=new Map<string,any>();
    decls:any[]=[];
    world=0;
    type=(x:any):any=>{
        const [k,a,b]=x;
        switch(k) {
        case "named": {
            const d=this.decls[a];
            if (!d || !d[0].length) return ["vacant",a];
            return ["t",text(d[0]),this.values(b),this.modules[d[1]]];
        }
        case "var": return this.variable(a);
        case "bottom": return ["bottom"];
        case "every": return ["all",this.variable(a),this.type(b)];
        case "vararg": return ["va",this.type(a),null];
        case "varargs": return ["va",this.type(a),this.val(b)];
        case "union": return ["union",this.type(a),this.type(b)];
        case "type": case "only": return [k,this.val(a)];
        default: throw Error("type "+k);
        }
    };
    variable(v:any) { return ["v",v[1],text(v[2]),this.type(v[3]),this.type(v[4])]; }
    values(xs:any) {
        const items=[];
        while(xs[0]!=="empty") {
            items.push(xs[0]==="more" ? this.val(xs[1]) : null);
            xs=xs.at(-1);
        }
        return items;
    }
    val=(v:any):any=>{
        const [k,a,b]=v;
        switch(k) {
        case "def": return ["module",this.modules[b]];
        case "sym": return ["s",text(a)];
        case "typ": return this.type(a);
        case "ptr":
            if (b[0]!=="nowhere") throw Error("non-null constant pointer");
            return ["bits",this.type(a),BigInt(v[3]).toString(16).padStart(16,"0")];
        case "bits": {
            const width=Number(this.decls[a[1]][8][1]);
            return ["bits",this.type(a),BigInt(b).toString(16).padStart(Math.ceil(width/8)*2,"0")];
        }
        case "struct":
            if (this.type(a)[1]==="DocLinkedList") {
                const docs=[];
                let fields=b;
                while(fields[0]==="more") {
                    const parts=[];
                    for(let vs=fields[1][2];vs[0]==="more";vs=vs[2]) parts.push(vs[1]);
                    if(parts.length!==5) throw Error("bad documentation record");
                    docs.push([this.val(parts[0]),this.val(parts[3]),this.val(parts[4])]);
                    fields=fields[2][1][2];
                }
                if (fields[0]!=="gap" || fields[1][0]!=="gap") throw Error("missing documentation sentinel");
                return ["docs",this.type(a),docs];
            }
            if(this.type(a)[1]==="SimpleVector") return ["sv",this.values(b)];
            if(this.type(a)[3]==="Core") {
                const vs=this.values(b), n=(v:any)=>Number("0x"+v[2]);
                switch (this.type(a)[1]) {
                case "QuoteNode": return ["q",vs[0]];
                case "GlobalRef": return ["g",vs[0][1],vs[1][1]];
                case "Binding": return ["binding",vs[0]];
                case "SSAValue": return ["ssa",n(vs[0])];
                case "SlotNumber": return ["slot",n(vs[0])];
                case "LineNumberNode": return ["line",n(vs[0]),vs[1]];
                }
            }
            return b[0]==="empty" ? ["singleton",this.type(a)] : ["struct",this.type(a),this.values(b)];
        case "ref": {
            const t=this.type(a);
            if (t[1]==="String") {
                const cs=this.objects.get(key(b));
                if (!cs || cs.at(-1)[1][2]!=="0") throw Error("no terminated String");
                return ["text",text(cs.slice(0,-1).map((c:any)=>c[1][2]))];
            }
            if (t[1]==="Expr") {
                const [[,head],[,args]]=this.objects.get(key(b));
                return ["e",text(head[1]),this.val(args)[1]];
            }
            if (t[1]==="Array") {
                const [[,item],[,size]]=this.objects.get(key(b));
                const data=this.objects.get(key(item[2]));
                const n=Number(size[2][1][2]);
                if (t[2][0][1]==="String") {
                    const start=Number(item[3]);
                    return ["strings",data.slice(start,start+n).map((c:any)=>this.val(c[1]))];
                }
                if (t[2][0][1]==="Any") return ["array",data.slice(Number(item[3]),Number(item[3])+n).map((c:any)=>c[0]==="none"?null:this.val(c[1]))];
                const start=Number(item[3]);
                return ["files",t,data.length,data.slice(start,start+n).map((c:any)=>c[0]==="none"?null:this.values(c[1][2]))];
            }
            const cells=this.objects.get(key(b));
            if (t[3]==="Main" && cells) return ["struct",t,cells.map((c:any)=>c[0]==="none"?null:this.val(c[1]))];
            return ["opaque",t];
        }
        default: throw Error("value "+k);
        }
    };
    apply([ts,ms,events]:any[],objects:any[] = []) {
        for(const r of this.hints.values()) this.objects.delete(key(r));
        for(const [r,cells] of objects) this.objects.set(key(r),cells);
        this.modules.push(...ms.map(([x]:any)=>text(x)));
        for(const [name,parent] of ms) this.scopes.set(text(name),[this.modules[parent],0,[]]);
        for(const [i,d] of ts) this.decls[Number(i)]=d.slice();
        const touched=new Set<number>(ts.map(([i]:any)=>Number(i)));
        for(const [kind,a,b,c] of events) {
            const i=this.world++;
            switch (kind) {
            case "uses": this.scopes.get(this.modules[a]!)[2].push([this.modules[b],0]); break;
            case "exports": this.exports.set(this.modules[a]+"."+text(b),true); break;
            case "means": {
                const name=this.modules[a]+"."+text(b);
                if (c[0]==="constant" && c[1][0]==="some") {
                    const v=this.val(c[1][1]);
                    if (v[0]==="files") this.arrays.set(name,c[1][1]);
                    this.names.set(name,alpha(v));
                } else if (c[0]==="imported") this.names.set(name,["imported",this.modules[c[1]],text(c[2]),c[3][0]==="true"]);
                else if(c[0]==="variable") this.variables.set(name,c);
                else this.names.set(name,c);
                break;
            }
            case "name_hint": this.hints.set(Number(a),b); break;
            case "sets_super": this.decls[a][3]=["some",b]; touched.add(Number(a)); break;
            case "sets_types": this.decls[a][5]=b; touched.add(Number(a)); break;
            case "adds": {
                const [sig,x,m,body,generator]=a;
                if (body[0]==="none") throw Error("a method without code");
                this.addMethod(i,[this.modules[m],text(x),this.type(sig),Number(body[1][3]),Number(body[1][4][0]==="true"),
                    text(body[1][7]),Number(generator[0]==="some"),fromBody(body,{val:this.val,type:this.type,text,modules:this.modules})]);
                break;
            }
            case "removes": this.methods.delete(Number(a)); this.bodies.delete(Number(a)); break;
            default: throw Error("unknown event "+kind);
            }
        }
        for(const [name,[_,r,t]] of this.variables) {
            const cell=this.objects.get(key(r))[0];
            this.names.set(name,["variable",this.type(t),cell[0]==="some" ? this.val(cell[1]) : null]);
        }
        for (const [name,v] of this.arrays) this.names.set(name,this.val(v));
        for (const i of this.hints.keys()) touched.add(i);
        for(const i of touched) {
            const [x,m,vars,s,ns,fields,cs,as,[k,n]]=this.decls[i];
            if (!x.length) continue;
            const t=["t",text(x),vars.map((v:any)=>this.variable(v)),this.modules[m]];
            this.addDecl([t,s[1]?this.type(s[1]):null,ns.map((y:string[])=>["s",text(y)]),fields.map(this.type),k,Number(n??0),cs.map(Number),as.map(Number),...(this.objects.get(key(this.hints.get(i)))?.map((c:any)=>Number(c[1][2]))??[0,0])]);
        }
    }
}

// `asked` holds the definition's answers for the names of `implicit_names`, after boot.jl and at the end.
export const implicit_names=(f:Form)=>f.refresh!.bindings.filter(r=>r[8] && [3,4,7,9].includes(r[3]&15));
export function compare(initial:Node[],forms:Form[],defs:Node,rows:Node[],scopes:Node[],asked:any[][],quiet=false) {
    let expected=new View();
    const actual=new Actual();
    const lines=["form\tline\tmoves\tbindings\texports\ttypes\tmethods\tdifferences\tfile\tphase\tchild_moves"];
    const diffs=["first\tlast\ttable\tname\trc1\tdefinition\tcause"];
    // The definition needs an element type even for the bare wrapper.
    // Keep both values in the output. Only this exact pair is explained, in
    // Core and where another module finds it through a `using`.
    const unset=["va",null,null], any=["va",["t","Any",[],"Core"],null], reason="bare Vararg has no T in rc1";
    const bare=["names","Core.Vararg",key(unset),key(any)].join("\t");
    let unexplained=0;
    const outstanding=new Map<string,{first:number,last:number}>();
    let moves=0;
    let nested=0;
    function describe(i:number) {
        const f=forms[i-1];
        return f ? [f.file.split("/").at(-1),f.expr[0]==="post" ? "setup" : f.expr[0]==="close" ? "return" : f.mod==="Base" && f.includes.length ? "enter" : "form",nested] : ["seed","initial",0];
    }
    let boot:string[]=[];
    let implicit=0;
    function imports(answers:any[]) {
        const names=[...expected.implicit.keys()];
        if (names.length!==answers.length) throw Error("not every implicit import was asked for");
        names.forEach((name,i)=>{
            const [k,v]=answers[i], a=key(expected.implicit.get(name)), b=key([Number(k),v[0]==="some" ? alpha(actual.val(v[1])) : null]);
            implicit++;
            if (a===b) return;
            const known=name.endsWith(".Vararg") && a===key([4,unset]) && b===key([4,any]);
            if (!known) unexplained++;
            diffs.push([previous,previous,"implicit",name,a,b,known ? reason : "unexplained"].join("\t"));
        });
    }
    function snapshot() {
        const want=expected.tables(),got=actual.tables(),end=["table\tname\trc1\tdefinition"];
        for (const table of Object.keys(want) as (keyof typeof want)[]) {
            const l=want[table],r=got[table];
            for (const name of [...new Set([...l.keys(),...r.keys()])].sort())
                end.push([table,name,key(l.get(name))??"-",key(r.get(name))??"-"].join("\t"));
        }
        return end;
    }
    let previous=-1;
    function check(i:number,line:number,n:number) {
        moves+=n;
        const want=expected.tables(),got=actual.tables();
        let differences=0;
        for(const table of Object.keys(want) as (keyof typeof want)[]) {
            const l=want[table],r=got[table];
            for(const name of new Set([...l.keys(),...r.keys()])) {
                const a=key(l.get(name))??"-",b=key(r.get(name))??"-";
                if (a===b) continue;
                differences++;
                const pair=[table,name,a,b].join("\t");
                const id=pair+"\t"+(pair===bare ? reason : "unexplained");
                if(pair!==bare) unexplained++;
                const prev=outstanding.get(id);
                if(prev && prev.last!==previous) {
                    diffs.push([prev.first,prev.last,id].join("\t"));
                    outstanding.delete(id);
                }
                outstanding.set(id,{first:outstanding.get(id)?.first??i,last:i});
            }
        }
        previous=i;
        lines.push([i,line,n,actual.names.size,actual.exports.size,actual.types.size,actual.methods.size,differences,...describe(i)].join("\t"));
        if(i===387) boot=snapshot();
        if (!quiet && [0,10,100,387,rows.length].includes(i)) console.log("form",i,"line",line,"moves",moves,"differences",differences);
    }
    // At an include, rc1's first snapshot inside the file also observes
    // the changes made before the call. Compare those together there.
    expected.reference(initial,[],scopes);
    actual.apply([defs[0].map((d:any,i:number)=>[i,d]),defs[1],defs[2]]);
    check(0,0,0);
    for (const [i,n,end,pc,delta,objects,request,inner,published] of rows) {
        if(Number(i)!==lines.length-1) throw Error("missing form before "+i);
        nested=Number(inner);
        const f=forms[Number(i)-1]!;
        if (end[1]?.[0]!=="returned") {
            console.error("stop",i,f.file,"line",f.line,"pc",pc,end[1]?.[0]==="stops" ? end[1][1][0]+" "+text(end[1][1][1]) : key(end).slice(0,280));
            break;
        }
        if(f.mod!=="Base") for(const child of f.includes) expected.reference(child.bindings,child.methods,child.scopes);
        expected.reference(f.bindings,f.methods,f.scopes);
        if (f.refresh) {
            const current=new View();
            current.reference(f.refresh.bindings,[],f.refresh.scopes);
            current.methods=expected.methods;
            current.bodies=expected.bodies;
            expected=current;
        }
        // The hook changes immediate declarations in place. Replay earlier
        // field and super events over them, exactly as Types.super_of does.
        const changes=delta.slice();
        if (f.expr[0]==="post") {
            changes[0]=delta[0].slice();
            if (actual.decls.length!==delta[0].length) throw Error("incomplete post-boot declarations");
            for (const [i,[n,d]] of delta[0].entries()) {
                const old=actual.decls[i];
                changes[0][i]=[n,d.slice()];
                if (d[3][0]==="none") changes[0][i][1][3]=old[3];
                if (!d[5].length) changes[0][i][1][5]=old[5];
            }
            actual.decls=[];
        }
        actual.apply(changes,objects);
        for(const [mod,name] of published) actual.publicOnly.set(actual.modules[mod]+"."+text(name),true);
        if (request[0]==="some") {
            const [kind,name,args]=request[1];
            if (kind!=="system") throw Error("unexpected host request "+kind);
            if (text(name)==="jl_set_istopmod") {
                const m=actual.modules[Number(args[0][1])]!;
                actual.scopes.get(m)[1]=1;
                if (args[1][1]==="1") actual.primary=m;
            } else if (text(name)!=="jl_load_" || f.includes[0]?.file!==text(args[1][1])) throw Error("unexpected file");
        }
        if(f.mod==="Base" && f.includes.length) {
            moves+=Number(n);
            lines.push([i,f.line,n,actual.names.size,actual.exports.size,actual.types.size,actual.methods.size,"-",...describe(Number(i))].join("\t"));
        }
        else check(Number(i),f.line,Number(n));
        if (f.refresh) imports(asked.shift()!);
    }
    for(const [id,{first,last}] of outstanding) diffs.push([first,last,id].join("\t"));
    if (!quiet) console.log(actual.bodies.size,"method bodies,",implicit,"implicit imports");
    return {lines,diffs,unexplained,boot,end:snapshot()};
}
