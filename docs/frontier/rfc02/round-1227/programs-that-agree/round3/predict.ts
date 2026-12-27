import assert from "node:assert/strict";
import { home, raw, test } from "./driver";

// Read the table from the checked model. The projection of real Julia
// characters to these three tags is a separate, empirical bridge.
function table() {
  const antt = checker();
  const r = Bun.spawnSync(["timeout","95s",antt,"nf","-j","1","src/Lib.antt","table"],
    { cwd: import.meta.dir, stderr: "inherit" });
  assert.equal(r.exitCode,0);
  const values = r.stdout.toString().match(/\b(true|false)\b/g);
  assert.equal(values?.length,9);
  return values!.join(",");
}

// Only emit numbers. Reading byte literals does not require executing
// the surrounding test or the contents of any string.
function samples() {
  const unique = new Set<string>();
  const pattern = /"(?:\\x[\da-fA-F]{2}){2,}"|\[(?:0x[\da-fA-F]{2}, *)+0x[\da-fA-F]{2}\]/g;
  for (const f of ["basic","types","util","stringview"]) {
    for (const [s] of raw("strings/"+f).matchAll(pattern)) {
      const nums = [...s.matchAll(/x([\da-fA-F]{2})/g)].map(m => parseInt(m[1],16));
      unique.add("String(UInt8[" + nums.join(",") + "])");
    }
  }
  return [...unique].join(",\n");
}

export function predict() {
  return `
const permitted = (${table()})
const samples = [${samples()}]
function tag(c)
    b = codeunits(string(c))
    x = first(b)
    0x80 <= x <= 0xbf && return 2
    need = x < 0xc0 || x >= 0xf8 ? 1 : x < 0xe0 ? 2 : x < 0xf0 ? 3 : 4
    length(b) < need ? 3 : 1
end
function forbidden(s)
    previous = 0
    for c in s
        current = tag(c)
        # The adjacent characters will be written in reverse order.
        previous != 0 && !permitted[(current-1)*3+previous] && return true
        previous = current
    end
    false
end
function check(seeds)
    strings = Set(a*b for a in seeds for b in seeds)
    hits = misses = invalid = naive = absent = 0
    firstbad = nothing
    for s in sort!(collect(strings),by=x->(ncodeunits(x),x))
        @assert ncodeunits(s) >= 4
        predicted = forbidden(s)
        r = reverse(s)
        bad = any(ri -> !(${test("strings/types",292).split("c == ")[1]}), eachindex(r))
        hits += bad
        if bad && firstbad === nothing
            firstbad = s
        end
        if bad
            missing = any(c -> all(!=(c),s), r)
            absent += missing
            missing || println("failed with all characters present ",codeunits(s)," => ",codeunits(r))
        end
        invalid += !isvalid(s)
        naive += bad != !isvalid(s)
        if bad != predicted && misses == 0
            println("first wrong prediction ",codeunits(s))
        end
        misses += bad != predicted
    end
    println("seeds / distinct inputs / invalid / broken / missing character ",
            (length(seeds),length(strings),invalid,hits,absent))
    println("errors with tag table / invalidity ", (misses,naive))
    firstbad === nothing || println("first violation ",codeunits(firstbad))
end
check(samples)
`;
}

function checker() {
  return process.env.ANTT ?? home + "/.local/share/rattle-toolchains/3237c149/antt";
}

export function proof() {
  const r = Bun.spawnSync(["/usr/bin/time","-f","proof elapsed=%e user=%U system=%S max_KiB=%M",
    "timeout","100s",checker(),"check","--no-cache","-j","1","--process-memory","4GiB","src"],
    { cwd: import.meta.dir, stdout: "inherit", stderr: "inherit" });
  assert.equal(r.exitCode,0);
}
