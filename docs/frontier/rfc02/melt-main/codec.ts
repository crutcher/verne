// A first-order field has a unique representation. Generate only the
// instances needed at the move boundary, including the mutual Value lists.
// An arbitrary default makes decoding total on malformed trees. A hit
// uses the inverse law only on a tree carrying a representation proof.
import type {T,Ctor} from "../one-evaluator/gen/core"
import {group,ids,type Model} from "./model"

const basis=`
abbrev pub Image : (V → Type 0) → Type 0
Image P = (v : V) × P v × ((w : V) → P w → w ≡ v)

abbrev pub digit : (n : ℕ) → Image (Is (num n))
digit n = (num n, refl, λ w h. h)

abbrev pub join : {P Q : V → Type 0} → Image P → Image Q → Image (Times P Q)
join a b = (pair a.0 b.0, (a.0, b.0, refl, a.1, b.1),
    λ w p. p.2 ∙ (λ i. pair (a.2 p.0 p.3 i) (b.2 p.1 p.4 i)))

abbrev pub readNat : V → ℕ
readNat (num n) = n
readNat _ = 0

pub undoNat : (n : ℕ) → readNat (digit n).0 ≡ n
undoNat n = refl
`
const moved='"Rattle.eval.specs.EvalIr.Moved"',state='"Rattle.eval.specs.EvalIr.State"',info='"Rattle.ir.specs.CodeInfo"'
const pattern=(n:number)=>n?"(suc "+pattern(n-1)+")":"zero"
const join=(a:string,b:string)=>"(join "+a+" "+b+")"
const cell=(a:string,b:string)=>"(pair "+a+" "+b+")"

export function codec(m:Model){
    const {core,tc,pat,number}=m
    const {head,arr,show,list,nat,option,data,records,bindings,subst}=core
    const names=new Map<string,string>([[nat,"Nat"],[moved,"Moved"],[state,"State"],[info,"Top"],[show([option,[list,info]]),"Bodies"]])
    const lines=[basis], done=new Set<string>([nat])
    function label(t:T){
        const k=show(t)
        if(!names.has(k))names.set(k,"Field"+names.size)
        return names.get(k)!
    }
    const blank="(num 0)"
    function visit(t:T){
        if(done.has(show(t)))return
        const d:string=head(t),ps:T[]=arr(t).slice(1),ds:string[]=m.alphabet.group(d)
        const pack:string[]=[],read:string[]=[],undo:string[]=[]
        for(const dd of ds)done.add(show(core.familyType(dd,ps)))
        for(const dd of ds){
            const ty:T=core.familyType(dd,ps), key=label(ty)
            const f="put"+key,g="read"+key,h="undo"+key, a="El "+tc(ty)
            const p=[`pub ${f} : (x : ${a}) → Image (Rep ${tc(ty)} x)`]
            const q=[`pub ${g} : V → ${a}`]
            const r=[`pub ${h} : (x : ${a}) → ${g} (${f} x).0 ≡ x`]
            const row=records.get(dd)
            const sub=dd==="×"?null:bindings(dd,ps)
            function type(x:T):T{return subst(m.types.ty(x),sub)}
            const variants:(Ctor|null)[]=row||dd==="×"?[null]:data.get(dd)
            if(!variants?.length)throw Error("No boundary reader for "+show(ty))
            let fallback=""
            for(const c of variants){
                const tag=c?number(c):-1
                const fields:T[]=c?c.fields.map(type):row?row.map((u:any)=>type(u.ty)):ps
                fields.forEach(visit)
                const vs=ids(fields.length)
                const args=c?vs:vs.map((v,i)=>"x."+(row?row[i].key:i))
                const source=c?pat(c,vs):"x"
                function assemble(xs:string[]){
                    if(!c)return row?"record { "+xs.map((x,i)=>row[i].key+" = "+x).join("; ")+" }":"("+xs.join(", ")+")"
                    if(dd===list)return xs.length?xs.join(" ∷ "):"[]"
                    return [m.types.name(c.key),...xs].join(" ")
                }
                const compact=dd===list && vs.length>0
                const image=(x:T,i:number)=>group([x===nat?"digit":"put"+label(x),args[i]])
                const cells=fields.map(image)
                const packed=compact?join(cells[0],cells[1]):cells.reduceRight((b,x)=>join(x,b),"(digit 0)")
                p.push(f+" "+source+" = "+(c?join("(digit "+tag+")",packed):packed))
                const payload=compact?cell(vs[0],vs[1]):vs.reduceRight((b,x)=>cell(x,b),"_")
                const matches=c?cell("(num "+pattern(tag)+")",payload):payload
                const decode=(v:string,i:number)=>"(read"+label(fields[i])+" "+v+")"
                q.push(g+" "+matches+" = "+assemble(vs.map(decode)))
                if(!fallback&&!fields.some(x=>ds.includes(head(x))))fallback=assemble(vs.map((_,i)=>decode(blank,i)))
                const proof=assemble(fields.map((x,i)=>"(undo"+label(x)+" "+args[i]+" i)"))
                r.push(h+" "+source+" = "+(vs.length?"λ i. "+proof:"refl"))
            }
            if(!fallback)throw Error("Need a default value for "+show(ty))
            q.push(g+" _ = "+fallback)
            pack.push(p.join("\n"));read.push(q.join("\n"));undo.push(r.join("\n"))
        }
        const block=(xs:string[])=>xs.length===1?xs[0]:"mutual\n  "+xs.join("\n").replaceAll("\n","\n  ")
        lines.push("abbrev "+block(pack),"abbrev "+block(read),block(undo))
    }
    visit(moved)
    visit([option,[list,info]])
    lines.push(`pub inverse : (x : El ${tc(moved)}) (v : V) → Rep ${tc(moved)} x v → readMoved v ≡ x
inverse x v h = ap readMoved ((putMoved x).2 v h) ∙ undoMoved x`)
    m.save("Codec",lines.join("\n\n"),"from std.Path use ap, ◌∙◌")
}
