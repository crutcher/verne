// Read small, pinned pieces of Julia's tests. Keep their oracles and replay
// them across byte views. Run from the repository root as in README.md.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

function program(root: string) {
  const lines = (name: string) =>
    readFileSync(root + "/share/julia/test/" + name + ".jl", "utf8").split("\n");
  const basic = lines("strings/basic"), util = lines("strings/util");
  const sv = lines("strings/stringview"), sub = lines("subarray");
  const part = (s: string[], i: number, j: number) => s.slice(i - 1, j).join("\n") + "\n";
  // Fail closed on source drift. Only these reviewed fragments supply Julia text.
  const snippets = part(basic,633,637) + part(basic,652,659) + part(basic,1175,1177)
    + part(basic,1575,1580) + part(util,763,768) + part(sv,39,40) + part(sv,92,96) + part(sub,602,604);
  assert.equal(createHash("sha256").update(snippets).digest("hex"),
    "acb1fbdd97443d332cf8e1f73085fdd7dc70d0e080404077fbd9fc444806b575");

  // Substitute one argument in an equality. The oracle stays outside the substitution.
  function cross(s: string[], n: number, expr: string, args: string, label: string, negative?: string) {
    const test = s[n-1].trim().split(" #")[0];
    assert(test.startsWith("@test ") && test.includes(expr));
    const name = negative ? `flg ? "${label}" : "${negative}"` : `"${label}"`;
    return `probe(${name}, ${args}) do sample\n ${test.slice(6).replace(expr,"sample")}\nend\n`;
  }

  return String.raw`
# First look for competitors at intermediate arities. This screen alone
# cannot tell whether any default expression gives an applicable argument.
function screen()
    seen = IdSet{Any}()
    groups = middle = overlaps = 0
    for name in names(Base, all=true)
        startswith(String(name), "#") && continue
        isdefined(Base,name) && !Base.isdeprecated(Base,name) || continue
        f = getfield(Base,name)
        (f isa Function || f isa Type) && !(f isa Core.Builtin) && !(f in seen) || continue
        push!(seen,f)
        allmethods = methods(f)
        bysite = Dict{Tuple{Symbol,Int},Vector{Method}}()
        for m in allmethods
            m.module === Base || continue
            push!(get!(Vector{Method},bysite,(m.file,m.line)),m)
        end
        for ms in values(bysite)
            length(ms) >= 3 && length(unique(m.nargs for m in ms)) >= 3 || continue
            groups += 1
            sort!(ms, by=m->m.nargs)
            for m in ms
                first(ms).nargs < m.nargs < last(ms).nargs || continue
                middle += 1
                for r in allmethods
                    r === m && continue
                    typeintersect(m.sig,r.sig) === Union{} && continue
                    overlaps += 1
                    println("overlap ",m.name," ",m.file,":",m.line," -> ",r.line)
                end
            end
        end
    end
    println("sites / intermediate methods / directed overlaps ",(groups,middle,overlaps))
end
println(VERSION)
screen()

# Compare each assertion across representations. The last column splits
# two hypotheses that agree on the four ordinary ranges.
const counts = Dict{Tuple{String,String},Int}()
const types = (Int, Int32, UInt, Int128)
function byteslice(a,lo,hi,I)
    if I === :split
        @assert lo == 1
        return view(a,Base.IdentityUnitRange(Base.OneTo(Int32(hi))))
    end
    view(a,I(lo):I(hi))
end
function probe(test, name, a, lo, hi)
    original = view(a, lo:hi)
    @assert test(original)
    profile = ""
    for I in (types..., :split)
        if I === :split && lo != 1
            profile *= "-"
            continue
        end
        v = byteslice(a,lo,hi,I)
        @assert parent(v) === a && axes(v) == axes(original) && v == original
        @assert Base.iscontiguous(v) && strides(v) == (1,)
        bounds = I === :split ? Int32 : I === Int32 ? Int : I
        size_type = I === :split ? Int : bounds
        @assert firstindex(v) isa bounds && lastindex(v) isa bounds && length(v) isa size_type
        # Even the public method can stay the same while the result changes.
        @assert which(isvalid, (Type{String},typeof(v))) === which(isvalid, (Type{String},typeof(original)))
        @assert which(hex2bytes, (typeof(v),)) === which(hex2bytes, (typeof(original),))
        status = try
            test(v) ? "." : "!"
        catch e
            if e isa MethodError && e.f === Base._byte_string_classify_nonascii
                @assert e.args === (v,firstindex(v),lastindex(v))
                "M"
            elseif e isa TypeError && e.expected === Int && e.got === length(v)
                "T"
            else
                rethrow()
            end
        end
        profile *= status
    end
    key = (name, profile)
    counts[key] = get(counts,key,0) + 1
end

function replay()
    ${part(sub,602,604).replace("@test ","@assert ")}
    ${part(basic,633,634)}
        ${cross(basic,635,"UInt8[byt]","UInt8[byt], 1, 1","ASCII","one invalid byte")}
    end
    end
    ${part(basic,652,656).replaceAll("@test ","@assert ")}
        ${cross(basic,657,"@view(bytes[1:end])","bytes, 1, length(bytes)","three valid bytes","three invalid bytes")}
    end
    end
    ${part(basic,1175,1175)}
        ${cross(basic,1176,"view(v, 2:3)","v, 2, 3","String")}
    end
    ${part(basic,1575,1575)}
        ${cross(basic,1577,"sv","v, 1, 5","transcode")}
    end
    ${cross(util,763,'view(b"012345",1:6)','b"012345", 1, 6',"hex2bytes")}
    probe("hex destination", b"012345ab", 1, 6) do s
        ${part(util,766,767)}
    end
    ${part(sv,39,39)}
    ${cross(sv,40,"@view b[1:3]","b, 1, 3","StringView bytes")}
    probe("StringView count", b, 1, 3) do v
        ${part(sv,92,92)}
        for op in (ncodeunits, isempty)
            @assert which(op, (typeof(s),)) === which(op, (typeof(StringView(b)),))
        end
        ${sv[94].trim().slice(6)}
    end
    # Compare a stricter equality with asking for the promised type itself.
    probe("StringView ===", b, 1, 3) do v
        ncodeunits(StringView(v)) === length(v)
    end
    probe("StringView count type", b, 1, 3) do v
        ncodeunits(StringView(v)) isa Int
    end
    probe("StringView empty", b, 1, 3) do v
        !isempty(StringView(v))
    end
end
replay()
println("Int Int32 UInt Int128 split | . pass, ! unequal, M bounds MethodError, T length TypeError, - omitted")
for k in sort(collect(keys(counts)))
    println(k[2], "  ", counts[k], "  ", k[1])
end

# An observation outside the public tests. Record the call that failed.
function forward()
    f = Base._isvalid_utf8_dfa
    s = Base._UTF8_DFA_ACCEPT
    b = UInt8[0xe0,0xa0,0x80]
    for I in (types..., :split)
        v = byteslice(b,1,3,I)
        println(I," bounds and length ", (typeof(firstindex(v)),typeof(length(v))))
        @assert applicable(f,s,v)
        for args in ((s,v), (s,v,firstindex(v)), (s,v,1,3))
            try
                @assert f(args...) === s
                println(length(args), " arguments, returned accept")
            catch e
                e isa MethodError && e.f === f || rethrow()
                @assert e.args === (s,v,firstindex(v),lastindex(v)) || e.args === args
                println(length(args), " arguments, failed at ", length(e.args))
            end
        end
    end
end
forward()
`;
}

for (const version of ["1", "2"]) {
  const root = (process.env.JULIAS ?? "/opt") + "/julia-1.14.0-rc" + version;
  const run = Bun.spawnSync(["timeout", "90s", root + "/bin/julia", "-O1", "--startup-file=no",
    "--threads=1", "-"], { stdin: Buffer.from(program(root)), stdout: "inherit", stderr: "inherit",
    env: { ...process.env, OPENBLAS_NUM_THREADS: "1" } });
  assert.equal(run.exitCode, 0);
}
