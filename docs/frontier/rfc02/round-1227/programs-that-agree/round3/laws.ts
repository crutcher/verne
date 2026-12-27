import assert from "node:assert/strict";
import { line, test } from "./driver";

// Take Julia's singleton domain and the equation from its reverseind test.
// A character tracked by that test may vanish. Quantify over the output.
const basic = "strings/basic";
const equation = test("strings/types", 292).split("c == ")[1];
assert.equal(equation, "s[reverseind(s, ri)] == r[ri]");
export const laws = `
function alphabet()
    bytes = UInt8[]
    ${line(basic, 633)}
        ${line(basic, 634)}
            @assert ${test(basic, 635)}
            push!(bytes, byt)
        end
    end
    @assert bytes == 0:255
    bytes
end

# Check a prediction separately from the observed difference. A wrong
# prediction should still give counts and a counterexample.
attaches(a,b) = 0xc0 <= a <= 0xf7 && 0x80 <= b <= 0xbf
function survey(bytes)
    hits = zeros(Int, 3)
    notpredicted = zeros(Int, 3)
    impossible = nonidempotent = changedbytes = 0
    for a in bytes, b in bytes
        s = String(UInt8[a,b])
        r = reverse(s)
        bad = any(ri -> !(${equation}), eachindex(r))
        impossible += any(c -> all(!=(c), s), r)
        t = String(UInt8[a,0x78,b])
        q = filter(!isvalid,t)
        different = collect(q) != filter(!isvalid,collect(t))
        twice = filter(!isvalid,q) != q
        nonidempotent += twice
        x, y = String(UInt8[a]), String(UInt8[b])
        joined = x * y
        shorter = length(joined) != length(x) + length(y)
        changedbytes += codeunits(joined) != UInt8[a,b]
        for (k, observed, predicted) in ((1,bad,attaches(b,a)),
                                         (2,different,attaches(a,b)),
                                         (3,shorter,attaches(a,b)))
            if observed && hits[k] == 0
                println("first difference ", (k,a,b))
            end
            if observed != predicted && notpredicted[k] == 0
                println("first missed prediction ", (k,a,b))
            end
            hits[k] += observed
            notpredicted[k] += observed != predicted
        end
    end
    println("reverseind / filter / concatenate, each of ",length(bytes)^2,
            ": ", hits, " prediction errors ",notpredicted)
    println("absent character / filter twice changes / changed bytes ",
            (impossible,nonidempotent,changedbytes))
end
survey(alphabet())
`;
