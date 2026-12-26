// Label the root of each quoted definition in a private copy. The marker
// discards its own number. profile.ts also checks literal erasure of the
// markers against both original normal forms before counting anything.
import {cpSync, mkdirSync, readFileSync, writeFileSync} from "node:fs"
import {resolve} from "node:path"
const project = resolve(process.argv[2])
const dir = project+"/labels"
mkdirSync(dir,{recursive:true})
cpSync(project+"/src",dir+"/src",{recursive:true})
cpSync(project+"/antt-project.json",dir+"/antt-project.json")
const file = (m:string)=>dir+"/src/"+m+".antt"
writeFileSync(file("Label"),`from Prim.Native.Nat use ℕ
from terms.Term use Term, Ty
from terms.Sound use combine, litE, identE, bind, rightE
from machine.Core use seq, fork, lit, ident, right

abbrev pub mark : {A B : Ty} → ℕ → Term A B → Term A B
mark {A} {B} n t = record {
  code = seq (seq (fork (lit n) ident) right) t.code;
  mean = t.mean;
  ok = λ g e h. bind
    (combine (litE {P = λ _. Unit {0}} tt) (identE h) (λ a b p q. rightE q))
    (t.ok g);
}
`)
writeFileSync(file("Lib"),"pub mod Label\n"+readFileSync(file("Lib"),"utf8"))
const names = ["driver"]
for (const m of JSON.parse(readFileSync(project+"/work/generated.json","utf8")).bodies) {
  const raw = readFileSync(file(m),"utf8")
  const text = raw.replace(/^(q(\S+)(?: [A-Z]\w*)* =)([^\n]*(?:\n [^\n]*)*)/gm, (_,lhs,k,body)=>{
    const id = 11000000000 + names.length
    names.push(k)
    if (body.trim()==="index") return lhs+" λ A. mark "+id+" (index A)"
    return lhs+" mark "+id+" ("+body+")"
  })
  writeFileSync(file(m),"from own.Label use mark\n"+text)
}
writeFileSync(dir+"/names",names.join("\n")+"\n")
console.log(names.length-1,"labels")
for(const tag of ["step","see"]) {
  const p=Bun.spawnSync([process.env.ANTT!, "nf", "-j", "1", "--process-memory", "4GiB", "--shared","--whole","src/Finish.antt",tag],
      {cwd:dir,maxBuffer:128*1024*1024})
  writeFileSync(dir+"/"+tag+".log",p.stderr)
  if(!p.success) {
    console.error((p.stdout.toString()+"\n"+p.stderr.toString()).split("\n").filter(s=>!/warning|DependsOnUnadmitted/.test(s)).join("\n").slice(0,1500))
    process.exit(1)
  }
  writeFileSync(dir+"/"+tag,p.stdout)
}
