// Check two pieces of state after a lookahead. A stream can have
// exactly the old position while a subsequent reset behaves differently.
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { required, save } from "../common";

const mark=(type:string)=>`io = IOBuffer("xy")
mark(io)
read(io, UInt8)
peek(io, ${type})
println((position(io), ismarked(io)))
`;
const prefix=(p:string)=>`io = IOBuffer("")
r = try startswith(io, ${p}) catch e; typeof(e) end
println((r, ismarked(io)))
`;
const marks={mark_char:mark("Char"),mark_byte:mark("UInt8")};
const prefixes={prefix_char:prefix("'a'"),prefix_string:prefix('"a"'),
  prefix_plain:`println(startswith("", 'a'))\n`};
for (const [name,inputs] of Object.entries({marks,prefixes})){
  const dir=join(required("EVAL_WORK"),name);
  mkdirSync(dir,{recursive:true});
  save(join(dir,"files.json"),Object.entries(inputs).map(([slug,body])=>{
    const file=join(dir,slug+".jl");
    writeFileSync(file,body);
    return {slug,file};
  }));
}
