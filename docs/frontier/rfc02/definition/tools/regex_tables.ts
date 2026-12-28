// Writes the character tables of the regular expressions, src/RegexTables.antt, from the run tables in crates/util/unicode.
//
//     bun regex_tables.ts [--check]     --check compares with the file that is there, and changes nothing
//     julia regex_tables.jl             asks this Julia about each character and each pair
//
// PCRE2 in Julia 1.14.0-rc1 and rc2 has Unicode 17, and the crate has 18. `later` has the word characters that are new in 18.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const later = `
558 58B-58C 5C8-5C9 B53-B54 1ADE-1ADF 1AEC-1AF0 208F 209D-209F
A7DD A7E2 AB6C-AB6D 107BB-107BF 10ECB-10ECF 10ED9-10EEE 10EF0-10EF9
11B0A 11DF0-11DF1 1246F 12475-1247F 12550-12686 18CD6-18CDA 18D1F-18D20
18E00-19191 191A0-191D2 1B123-1B128 1B168 1D127-1D128 1D25B-1D25C
1D6A6 1DF1F-1DF24 1DF2B-1DF81 1DF90-1DF96 1DFCD-1DFFF 2B81E 3D000-3FC3F`;
// Pairs that only case folding knows: neither is the other's upper or lower case (CaseFolding.txt, status S). PCRE2 in Julia 1.13 and later has them.
const folded = [[0x390, 0x1fd3], [0x3b0, 0x1fe3], [0xfb05, 0xfb06]] as const;
const limit = 0x110000;
const excluded = new Uint8Array(limit);
for (const range of later.trim().split(/\s+/)) {
  const [a,b=a] = range.split("-").map(s => parseInt(s,16));
  excluded.fill(1,a,b+1);
}

function array(src:string, name:string):number[] {
  const [,size,body] = src.match(new RegExp("pub const "+name+": \\[u[0-9]+; (\\d+)\\] = \\[([^\\]]*)\\];"))!;
  const ns = body.split(",").map(x=>x.trim()).filter(Boolean).map(Number);
  if (ns.length!==Number(size) || !ns.every(Number.isSafeInteger)) throw Error(name);
  return ns;
}

function expand(src:string) {
  const starts=array(src,"STARTS"), values=array(src,"VALUES");
  if(starts.length!==values.length || starts[0]!==0) throw Error("invalid run table");
  const table = new Uint8Array(limit);
  starts.forEach((c,i)=>table.fill(values[i],c,starts[i+1]??limit));
  return table;
}

// Fixed width fields. ASCII 48 to 87 need no escapes in string literals.
function digits(n:number, width=4):string {
  let result="";
  for(let i=0;i<width;i++,n=Math.floor(n/40)) result=String.fromCharCode(48+n%40)+result;
  if(n) throw Error("field too wide");
  return result;
}

export function tables(root:string) {
  const read=(name:string)=>readFileSync(join(root,"crates/util/unicode/src",name+".rt"),"utf8");
  const category=expand(read("category")), cases=read("case_table"), kind=expand(cases);
  const upper=array(cases,"UPPER"), lower=array(cases,"LOWER"), title=array(cases,"TITLE");
  const shift=(c:number, deltas:number[])=>(c+deltas[kind[c]])>>>0;
  const sets = new Uint8Array(limit);
  const keys = new Uint32Array(limit);
  const changed = new Set<number>();
  let classes="";
  for (let c=0;c<limit;c++) {
    const n=category[c];
    const word=!excluded[c] && ((n>=1 && n<=6) || (n>=9 && n<=12));
    const space=(n>=23 && n<=25) || (c>=9 && c<=13) || c===133 || c===0x180e;
    // 0 other, 1 word only, 2 word and decimal digit, 3 space.
    sets[c]=space ? 3 : n===9 ? 2 : word ? 1 : 0;
    if(c===0 || sets[c]!==sets[c-1]) classes+=digits(c)+digits(sets[c],1);
    const up=shift(c,upper);
    // Simple caseless equivalence, including final sigma and compatibility letters.
    // Neither dotted nor dotless I joins ASCII I under default PCRE options.
    keys[c]=excluded[c] || excluded[up] || c===0x130 || c===0x131 ? c : shift(up,lower);
    for(const mapped of [up,shift(c,lower),shift(c,title)]) {
      if(mapped!==c) { changed.add(c); changed.add(mapped) }
    }
  }
  for(const [a,b] of folded) { keys[b]=keys[a]; changed.add(a); changed.add(b) }
  const candidates=Array.from(changed).sort((a,b)=>a-b);
  const groups=new Map<number,number[]>();
  for(const c of candidates) {
    const key=keys[c];
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key)!.push(c);
  }
  let aliases="";
  for(const c of candidates) {
    const others=groups.get(keys[c])!.filter(x=>x!==c);
    if(!others.length) continue;
    if(others.length>3) throw Error("fold class too large");
    aliases+=digits(c)+digits(others[0])+digits(others[1]??c)+digits(others[2]??c);
  }
  return { classes, aliases, sets, keys, candidates };
}

/** The module. The digits are in lists of short strings, since a look into a string goes through it from its start. */
export function module(root: string) {
  const t = tables(root);
  let code = `-- Written by tools/regex_tables.ts from the tables in crates/util/unicode. Each row starts with a character, as four digits to the base 40, where the
-- digit d is the character 48 + d. In \`classes\` follows what the characters from there on are: 0 something else, 1 a letter or another word
-- character, 2 a decimal digit, 3 a space. In \`aliases\` follow three characters that differ from it only in case, or the character itself.
from Prim.Native.Nat use ℕ
from Prim.Native.String use String
from std.List use List, [], ◌∷◌
`;
  for (const name of ["classes", "aliases"] as const) {
    const blocks = t[name].match(/.{1,128}/g)!.map(b => JSON.stringify(b));
    code += `\nabbrev pub ${name} : List String\n${name} = [\n  ${blocks.join(",\n  ")}\n]\n\nabbrev pub ${name}_size : ℕ\n${name}_size = ${t[name].length}\n`;
  }
  return code;
}

if (import.meta.main) {
  const file = resolve(import.meta.dir, "../src/RegexTables.antt"), code = module(resolve(import.meta.dir, "../../../../.."));
  if (Bun.argv[2] !== "--check") writeFileSync(file, code);
  else if (readFileSync(file, "utf8") !== code) throw Error("src/RegexTables.antt is not what this writes");
}
