import assert from "node:assert/strict";
import { line, test } from "./driver";

// Select a literal in the call, never in its expected value. For the
// chained sort assertion keep just the first comparison. Two findprev
// tests also need their starting key translated.
function rows(file: string, numbers: number[], kind: "vector" | "text") {
  return numbers.map(n => {
    const [call, expected = "true"] = test(file, n).split(/ ===? /);
    const arg = call.match(kind === "vector" ? /\[[\d, ]+\]/ : /(?:T\()?"[^"]+"\)?|""/);
    assert(arg);
    const literal = arg[0].match(/"[^"]*"/)?.[0] ?? arg[0];
    let body = call.replace(arg[0].startsWith("T(") ? arg[0] : literal, "x");
    if (call.startsWith("findprev")) body = body.replace(/, (\d+)\)$/, ", $1 + shift)");
    const keys = /^(find|arg|sortperm)/.test(call);
    return `probe(:${kind}, "${file}:${n}", ${literal}, (x,shift) -> ${body}, ${expected}, ${keys})`;
  }).join("\n");
}

const sv = "strings/stringview";
const backing = test(sv, 48).replace(line(sv,615).slice(4), "x");
assert.equal(backing, "Symbol(x) === :ab");
const one = test(sv, 618).split(" == ");
assert.equal(one[0], "one(s)");
export const transport = `
using Test: GenericString
include(joinpath(Sys.BINDIR,"..","share","julia","test","testhelpers","OffsetArrays.jl"))
include(joinpath(Sys.BINDIR,"..","share","julia","test","testhelpers","ImmutableArrays.jl"))
using .OffsetArrays: OffsetArray
using .ImmutableArrays: ImmutableArray
const totals = Dict{Symbol,Vector{Int}}()

function variants(kind, a)
    if kind == :vector
        return Any[[(string(T), view(copy(a),T(1):T(length(a))), 0)
                     for T in (Int,Int32,UInt,Int128)]...,
                   ("immutable",ImmutableArray(copy(a)),0),
                   ("offset0",OffsetArray(copy(a),0),0),
                   ("offset-3",OffsetArray(copy(a),-3),-3)]
    elseif kind == :text
        bytes = Vector{UInt8}(a)
        return Any[("substring",SubString(a),0), ("generic",GenericString(a),0),
                   ("annotated",Base.AnnotatedString(a),0),
                   ("vector",StringView(bytes),0),
                   ("immutable",StringView(ImmutableArray(bytes)),0),
                   ("codeunits",StringView(codeunits(a)),0)]
    end
    b = codeunits(a)
    Any[("codeunits",StringView(codeunits(String(a))),0),
        ("range",StringView(first(b):last(b)),0),
        ("view",StringView(view(b,1:length(b))),0),
        ("immutable",StringView(ImmutableArray(b)),0),
        ("offset0",StringView(OffsetArray(b,0)),0)]
end

function translated(y, expected, shift, keys)
    delta = keys ? shift : 0
    if expected isa AbstractVector
        return firstindex(y) == firstindex(expected)+shift &&
            length(y) == length(expected) && all(i == j+delta for (i,j) in zip(y,expected))
    end
    expected === nothing ? y === nothing : y == expected+delta
end

function probe(kind, site, seed, observe, expected, keys=false)
    @assert observe(seed,0) == expected
    counts = get!(totals,kind,zeros(Int,3))
    for (label,x,shift) in variants(kind,seed)
        @assert length(x) == length(seed) && all(i == j for (i,j) in zip(x,seed))
        if kind == :vector
            @assert firstindex(x) == firstindex(seed)+shift
            @assert shift != 0 || axes(x) == axes(seed)
        end
        counts[1] += 1
        ok, moved, detail = try
            y = observe(x,shift)
            raw = y == expected
            fixed = shift == 0 ? raw : translated(y,expected,shift,keys)
            (raw, fixed, raw ? "" : repr(y))
        catch e
            e isa InterruptException && rethrow()
            (false, false, string(typeof(e), e isa MethodError ? string(" at ", e.f) : ""))
        end
        counts[2] += !ok
        counts[3] += !moved
        if !ok || !moved
            println(site," ",label," ",moved ? "shift" : "check"," ",detail)
        end
    end
end
${rows("arrayops",[14,668,670,671,681,689,690,735,736,1801,3033],"vector")}
${rows("sorting",[40,49,79],"vector")}
${rows("strings/basic",[82,86,92,96,481,727],"text")}
${rows("strings/util",[22,23,139,143,202,228,322,329],"text")}
let
    ${line(sv,615)}
    probe(:backing,"Symbol",s,(x,shift) -> ${backing},true)
    probe(:backing,"one",s,(s,shift) -> begin
        e = ${one[0]}
        e == ${one.at(-1)} && e*s == s*e == s
    end,true)
end
for k in sort(collect(keys(totals)))
    println(k," trials / raw / after translation ",totals[k])
end
`;
