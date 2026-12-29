import {cpSync} from "node:fs";
import {resolve} from "node:path";
import {antt,execute,fresh,julia,limits,project,rc2,scratch} from "../study";
const semantics = resolve(process.env.RATTLE!, "rattle/logic/semantics");
project(scratch,"own",{
    RattleIeee:resolve(semantics,"ieee"),
    RattleIntegers:resolve(semantics,"integers")
});
cpSync(import.meta.dir+"/src",scratch+"/src",{recursive:true});
console.log(execute([antt,"check",...limits,...fresh,"src"]).trim().split("\n").at(-1));
julia(import.meta.dir,"cases.jl",rc2);
