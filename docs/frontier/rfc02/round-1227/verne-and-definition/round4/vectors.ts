// Close the same target body with two bindings. Check the exact new
// text against the parameterized theorem before handing it to Verne.
import {readFileSync,writeFileSync,appendFileSync} from "node:fs"
function parse(arg:string) {
    if (arg==="") return []
    return arg.split(",").map(s=>{
        if(!/^-?[0-9]+$/.test(s))throw Error("Use comma-separated decimal integers")
        const n=BigInt(s)
        if(n!==BigInt.asIntN(64,n))throw Error("Outside Int64")
        return n
    })
}
const body=readFileSync(import.meta.dir+"/vectors.jl","utf8")
const raw=process.argv.slice(2)
const pairs=raw.length?[raw]:[["",""],["1,2","1,2,3"],["-9223372036854775808,0","-9223372036854775808,1"]]
const tuple=(xs:bigint[])=>xs.length?"("+xs.join(", ")+",)":"()"
const words=(xs:bigint[])=>"(omega, ".repeat(xs.length)+"tt"+")".repeat(xs.length)
// Parentheses must nest one proof of bounds beside its tail.
const list=(ns:(bigint|number)[])=>ns.length?"[ "+ns.join(", ")+" ]":"[]"
const results=pairs.map(([left,right],i)=>{
    const a=parse(left), b=parse(right)
    const prefix=`a = (1, ${tuple(a)})\nb = (2, ${tuple(b)})\n`
    const text=prefix+body
    writeFileSync("pair"+i+".jl",text)
    const unsigned=(xs:bigint[])=>list(xs.map(x=>BigInt.asUintN(64,x)))
    return `
abbrev xs${i} : List ℕ
xs${i} = ${unsigned(a)}
abbrev ys${i} : List ℕ
ys${i} = ${unsigned(b)}
abbrev pre${i} : List ℕ
pre${i} = ${list([...Buffer.from(prefix)])}
abbrev src${i} : List ℕ
src${i} = ${list([...Buffer.from(text)])}
pub pair${i} : Installed xs${i} ys${i} pre${i} src${i}
unfolding own.Target.RUN
pair${i} = (refl, refl, install xs${i} ys${i} src${i} ${words(a)} ${words(b)} omega omega refl)
`
})
writeFileSync("src/Pairs.antt",`from Prim.Native.Nat use ℕ
from std.List use List, [], ◌∷◌
from std.Path use refl
from own.Both use install, Installed
`+results.join(""))
appendFileSync("src/Lib.antt","pub mod Pairs\n")
