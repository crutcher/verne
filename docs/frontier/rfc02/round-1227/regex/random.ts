// Generate complete Julia calls without asking either matcher what they do.
// There are ten independent entry points in one image, each with 50 searches.
import {mkdirSync, writeFileSync} from "node:fs";
const work = process.env.EVAL_WORK;
if (!work) throw Error("Set EVAL_WORK");
const out = work + "/suite";
mkdirSync(out,{recursive:true});
let state = 924;
function roll(n:number) {
  state = (Math.imul(1664525,state)+1013904223) >>> 0;
  return Math.floor(state * n / 4294967296);
}
const pick = <T>(xs:T[]) => xs[roll(xs.length)]!;
const atoms = ["a","b","Σ","é","\\d","\\w","[ab]","[^a]","[A-Z]",".","\\s","(?:a|b)","(?:ab|a)"];
const alphabet = Array.from("aaaAbbcZx19_ \nßéΣςλ🐈");
const patterns = [
  "(?<part>a+)(b)?","(?<part>.)()","(?<part>\\w+)(?:-(\\d+))?",
  "(.)(.*)", "(..?)(.*)", "(.+?)(a?)", "(a)?(b)*", "(?<=a)(.)", "(?=a)(.*)",
  "^(.*?)([0-9]*)$", "(.)(..)", "((?:a|b)+)", "(a)?()", "(\\b\\w+)", "(a|ab)(b?)"
];
const quote = (s:string) => JSON.stringify(s).replaceAll("$","\\$");
const cases:string[] = [], seen = new Set<string>();
let code = String.raw`
# A tag, then a count and byte spans. Each span is its one-based offset,
# size in bytes, and the actual bytes. An absent group has offset zero.
put(x) = write(stdout, UInt8(x))
function span(i,s)
    put(i)
    if s !== nothing
        put(ncodeunits(s))
        write(stdout,s)
    end
    nothing
end
function probe(re,subject,i,named)
    try
        m = match(re,subject,i)
        if m === nothing
            put(0)
        else
            put(1)
            put(length(m.captures))
            span(m.offset,m.match)
            for j in eachindex(m.captures)
                span(m.offsets[j],m.captures[j])
            end
            if named
                m["part"] == m[1] || error("capture name")
            end
        end
    catch e
        e isa StringIndexError || rethrow()
        put(2)
        put(e.index)
    end
    nothing
end
`;
while (cases.length < 500) {
  const i = cases.length;
  const atom = pick(atoms), end = pick(["","a","(b)?","(?=.)","$","(.*)"]);
  const pat = roll(2) ? pick(patterns) : "(" + atom + pick(["","+","?","*?","{1,3}","++"]) + ")" + end;
  const flags = pick(["","i","s","m","x","im","a","as","ai"]);
  const chars = Array.from({length:1+roll(13)},()=>pick(alphabet));
  const s = chars.join("");
  const start = roll(3)===0 ? 1 : flags.includes("a") ? 1+roll(Buffer.byteLength(s)+1)
    : 1+Buffer.byteLength(chars.slice(0,roll(chars.length+1)).join(""));
  const key = JSON.stringify([pat,flags,s,start]);
  if (seen.has(key)) continue;
  seen.add(key);
  if (i % 50 === 0) code += "\nfunction t" + String(1+i/50).padStart(3,"0") + "()\n";
  const re = i%2===0 ? 'r"'+pat+'"'+flags : "Regex("+quote(pat)+","+quote(flags)+")";
  code += "    probe("+re+","+quote(s)+","+start+","+pat.includes("(?<part>")+")\n";
  cases.push(key);
  if (i%50===49) code += "    nothing\nend\n";
}
writeFileSync(out+"/Random.jl",code);
writeFileSync(out+"/inputs.jsonl",cases.join("\n")+"\n");
