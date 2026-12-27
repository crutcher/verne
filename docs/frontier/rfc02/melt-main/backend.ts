// Direct emission for comparison with the checked term.
// A number or character is untagged. Products are right spines ending
// in zero. Sums pair a constructor number with the product of its fields.
// Give mutually recursive sorts disjoint constructor numbers.
import type { quoteAll } from "./front"
import type { Node } from "../one-evaluator/gen/quote"

export function emit({core,alphabet,history,terms,root}: Awaited<ReturnType<typeof quoteAll>>) {
    const {data,records,ctors,nat,char,str,list,option,bool,head} = core
    const {group,stem} = alphabet
    type C = string
    const rows:string[] = [], pool=new Map<string,C>()
    function code(op:string,...args:C[]):C {
        const s=[op,...args].join(" ")
        if (!pool.has(s)) pool.set(s,"r"+(rows.push(s)-1))
        return pool.get(s)!
    }
    const id=code("ident"), left=code("left"), right=code("right")
    const seq=(x:C,y:C)=>code("seq",x,y), pair=(x:C,y:C)=>code("fork",x,y)
    const app=(x:C,y:C)=>code("applied",x,y), lit=(n:number|string)=>code("lit",String(n))
    const lam=(x:C)=>code("lam",x), delay=(x:C)=>lam(seq(left,x)), force=(x:C)=>app(x,lit(0))
    const op=(x:C,k:string,y:C)=>seq(pair(x,y),code("prim",k))
    const field=(x:C,i:number):C=>i?field(seq(x,right),i-1):seq(x,left)
    const prod=(xs:C[])=>xs.reduceRight((y,x)=>pair(x,y),lit(0))
    const sum=(i:number,xs:C[])=>pair(lit(i),prod(xs))
    const args=(n:number)=>Array.from({length:n},(_,i)=>code("access",String(n-i-1)))
    const curry=(n:number,x:C)=>args(n).reduce(lam,x)
    const cases=(sel:C,arms:C[])=>seq(pair(sel,id),arms.reduceRight((b,a)=>code("split",a,b),id))
    const labels = new Map<string,()=>C>()
    const family=(d:string)=>group(d).flatMap((x:string)=>data.get(x))
    const tag=(c:any)=>family(c.owner).indexOf(c)
    const fieldAt=(x:C,c:any,i:number)=>c.owner===list && i===1 ? seq(seq(x,right),right) : c.owner===nat?op(x,"subN",lit(1)):field(seq(x,right),i)
    const selector=(x:C,d:string)=>d===nat?op(x,"minN",lit(1)):seq(x,left)
    const arms=(d:string,f:(c:any)=>C)=>family(d).map(f)
    const children=(d:string,c:any)=>c.fields.flatMap((t:any,i:number)=>group(d).includes(head(t))?[i]:[])

    // A fixpoint gets (self,(closed-over arguments,object)). Each branch
    // takes the recursive answer immediately after its recursive field.
    function fold(d:string,mutual=false) {
        const cs=mutual?family(d):data.get(d), n=cs.length, raw=seq(right,right)
        const slow=d===nat || d===list
        const bs=arms(d,c=>{
            if (!cs.includes(c)) return lit(0)
            let k=seq(right,args(n+1)[cs.indexOf(c)])
            if (slow && !c.fields.length) return force(k)
            for (const [i,t] of c.fields.entries()) {
                const v=fieldAt(raw,c,i)
                k=app(k,v)
                if (group(d).includes(head(t))) {
                    const h=mutual||head(t)===d ? app(left,v) : lit(0)
                    k=app(k,slow?delay(h):h)
                }
            }
            return k
        })
        return curry(n+1,code("fix",cases(selector(raw,d),bs)))
    }
    // A history stores one thunk per recursive field. A thunk gives the
    // result on that child and a table for its own children.
    function table(d:string) {
        const n=group(d).length, raw=seq(right,right)
        const bs=arms(d,c=>{
            const k=seq(right,args(n+1)[group(d).indexOf(c.owner)])
            const kids=prod(children(d,c).map((i:number)=>delay(app(left,fieldAt(raw,c,i)))))
            return seq(pair(id,kids),pair(app(seq(left,k),pair(seq(left,raw),right)),right))
        })
        return curry(n+1,seq(code("fix",cases(selector(raw,d),bs)),left))
    }
    function matrix(key:string) {
        const {expr,inputs}=history.matrices.get(key)
        const extra=(x:any):number=>"id" in x?0:Math.max(...x.arms.map((a:any)=>a.locals.length-x.args.length+extra(a.tree)))
        const more=Array.from({length:extra(expr)},(_,i)=>"b"+i), names=inputs.concat(more)
        const env=new Map<string,C>(names.map((v:string,i:number)=>[v,args(names.length)[i]]))
        env.set("z.0",seq(env.get("z")!,left))
        env.set("z.1",seq(env.get("z")!,right))
        function walk(x:any,vars:Map<string,C>,used:number):C {
            function get(v:string):C {
                if (vars.has(v)) return vars.get(v)!
                const cut=v.lastIndexOf("."), p=+v.slice(cut+1)
                if (cut<0 || !Number.isInteger(p)) throw Error(key+" unknown "+v)
                return seq(force(field(get(v.slice(0,cut)),Math.floor(p/2))),p%2?right:left)
            }
            if ("id" in x) return x.env.concat(more.slice(used)).map(get).reduce(app,get("p"+x.id))
            const raw=get(x.scr), bs=arms(x.d,()=>lit(0))
            for (const a of x.arms) {
                const scope=new Map(vars), c=ctors.get(a.c)
                let n=used
                a.fields.forEach((v:string,i:number)=>scope.set(v,fieldAt(raw,c,i)))
                a.locals.forEach((v:string,i:number)=>scope.set(v,get(x.args[i]??more[n++])))
                bs[tag(c)]=walk(a.tree,scope,n)
            }
            return cases(selector(raw,x.d),bs)
        }
        return curry(names.length,walk(expr,env,0))
    }
    const two=args(2)
    const cons=(x:C,xs:C)=>pair(lit(1),pair(x,xs))
    for(const k of "addN subN mulN divN modN powN maxN minN xorN andN orN cmpN".split(" "))
        labels.set("S."+k,()=>curry(2,k==="cmpN"?pair(op(two[0],k,two[1]),lit(0)):op(two[0],k,two[1])))
    labels.set("S.logN",()=>lam(op(right,"logN",lit(0))))
    labels.set("S.succ",()=>lam(op(right,"addN",lit(1))))
    labels.set("S.pair",()=>curry(2,prod(two)))
    labels.set("S.fst",()=>lam(field(right,0)))
    labels.set("S.snd",()=>lam(field(right,1)))
    labels.set("X.foldChar",()=>curry(2,app(two[0],two[1])))
    for(const [d,cs] of data) {
        if (d===char) continue
        const k=d===nat?"D.foldNat":d===list?"D.foldList":d===option?"S.foldOption":
            d===bool?"S.foldBool":core.tail(d)==="Ordering"?"S.foldOrdering":"X.fold"+stem(d)
        labels.set(k,()=>fold(d))
        if (d===nat) continue
        for (const c of cs) labels.set(alphabet.intro(c.key),()=>curry(c.fields.length,sum(tag(c),args(c.fields.length))))
    }
    for(const [d,fs] of records) {
        labels.set("X.pack"+stem(d),()=>curry(fs.length,prod(args(fs.length))))
        for (const [i,f] of fs.entries()) labels.set("X.get"+stem(d)+"_"+f.key,()=>lam(field(right,i)))
    }
    // Use Core’s compact cons cells and its existing length instruction.
    labels.set("S.cons",()=>curry(2,cons(two[0],two[1])))
    for (const d of [nat,list,'"Rattle.base.specs.Value"']) labels.set("X.tabulate"+core.tail(d).replace("ℕ","Nat"),()=>table(d))
    const globals=new Map<string,C>()
    function atom(k:string):C {
        if (labels.has(k)) return labels.get(k)!()
        if (k.startsWith("S.lit ")) return lit(k.slice(6))
        if (k.startsWith("X.matrix")) return matrix(k.slice(2))
        if (k.startsWith("mutual ")) return fold(k.slice(7),true)
        if (k.startsWith("X.field")) return lam(field(right,Number(k.split("_")[1])))
        if (k.startsWith("X.tuple")) {const n=+k.slice(7);return curry(n,prod(args(n)))}
        if (k.startsWith("X.literal ") || k.startsWith("X.listnum ")) {
            const xs= k.startsWith("X.listnum ")? k.slice(10).match(/\d+/g)! :
                [...JSON.parse(k.slice(10))].map(s=>s.codePointAt(0)!)
            // Build a long closed table in tail position.
            let end=id
            for (const x of xs) end=seq(k.startsWith("X.listnum ") ? cons(lit(x),id) : sum(1,[lit(x),id]),end)
            return seq(sum(0,[]),end)
        }
        throw Error("No instruction for "+k.slice(0,100))
    }
    function tree(n:Node):C {
        const k=n.label
        if (k.startsWith("#")) return code("access",k.slice(1))
        if (globals.has(k)) return globals.get(k)!
        const [a,b,c]=n.kids.map(tree)
        switch(k) {
            case "app": return app(a,b)
            case "lam": return lam(a)
            case "hold": return delay(a)
            case "force": return force(a)
            case "choose": return cases(seq(a,left),[c,b])
            case "both": return cases(seq(a,left),[sum(0,[]),b])
            case "either": return cases(seq(a,left),[b,sum(1,[])])
        }
        const out=atom(k)
        globals.set(k,out)
        return out
    }
    // Cache pure table queries at the argument, never the machine state.
    for (const [k,n] of terms) {
        const tableQuery = /\.(is_base_export|is_core_export|op_of|base_name|core_name)"$/.test(k)
        const body = tableQuery && n.label==="lam" ? lam(code("memo",tree(n.kids[0]))) : tree(n)
        const fn = k==='"native.List.length"' ? lam(code("attempt","lengthOp",app(body,right))) : body
        globals.set(k,code("closed",fn))
    }
    // Only live nodes of the move count. The separate fixture file has
    // several roots and retains all of them. Names need not be consecutive.
    const entry=globals.get(root)!
    const keep=new Set([entry])
    if (root==='"Rattle.eval.specs.EvalIr.move"') {
        for (let i=rows.length-1;i>=0;i--) if (keep.has("r"+i))
            for (const ref of rows[i].match(/\br\d+\b/g)??[]) keep.add(ref)
    } else rows.forEach((_,i)=>keep.add("r"+i))
    const text=rows.map((s,i)=>keep.has("r"+i)?"r"+i+" = "+s+"\n":"").join("")
    return {text, entry, globals}
}
