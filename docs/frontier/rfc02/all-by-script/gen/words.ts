// Each literal is a separate theorem. A different encoding of a string
// here would fail against the definition's own bytes.
import {writeFileSync} from "node:fs"
import {ident} from "./data"
import {stop,Term} from "./terms"
let owner="words"
export function nextWords(lib:string){ owner=lib; literals.clear() }
const literals=new Map<string,string>()
export function literal(t:Term){
    if(!t.key.startsWith("X.literal "))stop("computed string")
    const s=JSON.parse(t.key.slice(10)) as string
    if(!/^[\x20-\x7e]{0,24}$/.test(s))stop("long or non-ASCII string")
    const id="text_"+ident(s)
    literals.set(id,s)
    return owner+"::"+id+"()"
}
export function emitWords(home:string){
    const body=[...literals].sort().map(([id,s])=>{
        let v="Rc::new(L::Nil)"
        for(const x of [...Buffer.from(s)].reverse())v="Rc::new(L::Cons("+x+"u64, "+v+"))"
        return "pub fn "+id+"() -> Rc<L<u64>>\n    ensures { result ≡ Text.bytes "+JSON.stringify(s)+" }\n{\n    "+v+"\n}"
    })
    writeFileSync(home+"/"+owner+"/src/lib.rt",`#![targets("x86_64-linux")]
#![total]
#![never_panics]

//! Literal byte lists emitted by gen/words.ts.
use std::rc::Rc;
use data::L;
ghost { use text.TextBytes as Text };

${body.join("\n\n")}
`)
}
