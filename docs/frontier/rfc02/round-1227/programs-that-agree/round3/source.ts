import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { home, hash } from "./driver";

const path = home + "/src/crutcher/verne-yardstick/corrected";
type Site = [id: string, local: string, first: number, last: number, swap: number, wrap: number];
const sites: Site[] = [
  ["C065","a",3,3,0,4], ["C066","t",8,9,0,11], ["C067","x",5,5,7,6],
  ["C069","x",3,3,3,6], ["C074","x",10,10,3,11], ["C077","ys",3,3,9,5],
  ["C078","z",20,21,27,4], ["C099","h",8,9,13,11], ["C189","x",6,6,3,7],
];
const original = sites.map(([id]) => readFileSync(path + "/in/" + id + ".in", "utf8"));
assert.equal(hash(original.join("")), "e85b04322657c9f0d777262298e791c5bf08fd011b9654a70d4695b31b150d0d");

// Only these reviewed binding regions contain the local and its uses.
// Edit by original line number, then permute. No edit moves a use before
// its definition. The added signature specializes an existing generic.
function* generate() {
  for (const [i, [id,name,first,last,swap,wrap]] of sites.entries()) {
    const results = JSON.parse(readFileSync(path + "/rc1/" + id + ".json", "utf8"));
    assert.equal(results.length, 2);
    assert.deepEqual(results[0],results[1]);
    assert.equal(results[0].status, 0);
    assert(!original[i].includes("FreshDraw"));
    for (let m=0; m<16; m++) {
      if ((m & 2) && !swap) continue;
      const ls = ["",...original[i].split("\n")];
      if (m & 1) {
        for (let j=first; j<=last; j++)
          ls[j] = ls[j].replace(new RegExp("\\b"+name+"\\b","g"),"FreshDrawLocal");
      }
      if (m & 2) [ls[swap],ls[swap+1]] = [ls[swap+1],ls[swap]];
      if (m & 4) ls[0] = "f(::Val{:FreshDrawTag}) = nothing";
      if (m & 8) {
        assert(ls[wrap].startsWith("println("));
        ls[wrap] = "FreshDrawOnce() = "+ls[wrap]+"\nFreshDrawOnce()";
      }
      const code = ls.join("\n").replace(/^\n/, "");
      assert.equal(code === original[i], !m);
      yield `trial("${id}",${m},${JSON.stringify(code)},UInt8${JSON.stringify(results[0].out)})`;
    }
  }
}

// Julia's include_string evaluates whole scripts. Capture raw output bytes
// in a temporary file. Ignore Julia's own diagnostics, as specified.
export const source = `
const totals = zeros(Int,16,2)
function trial(id, m, code, expected)
    success, bytes = mktemp() do _, io
        ok = redirect_stdout(io) do
            try
                Base.include_string(Module(),code,id)
                true
            catch e
                e isa InterruptException && rethrow()
                println(stderr,id," ",m," ",typeof(e))
                false
            end
        end
        flush(io)
        seekstart(io)
        ok,read(io)
    end
    equal = success && bytes == expected
    if m == 0
        @assert equal id
        return
    end
    totals[m+1,1] += 1
    totals[m+1,2] += !equal
    equal || println("changed ",id," mask ",m)
end
${[...generate()].join("\n")}
println("by mask, rename=1 swap=2 method=4 wrap=8 ",totals[2:end,1])
println("source trials / changed ",sum(totals,dims=1))
`;

// Independent inventory of the archive. Count distinct ids, not attempts.
// This reads names only. The experimental oracle comes solely from rc1/.
export function archive() {
  const entries = new Set(readdirSync(path + "/said"));
  const ids = (ext: string) => [...entries].filter(s => s.endsWith(ext)).map(s => s.slice(0,-ext.length));
  const answers = ids(".json"), attempts = ids(".not");
  const both = attempts.filter(id => entries.has(id+".json"));
  const only = attempts.filter(id => !entries.has(id+".json"));
  console.log("archive answers / attempt records / both / attempt only",
    answers.length,attempts.length,both.length,only);
}
