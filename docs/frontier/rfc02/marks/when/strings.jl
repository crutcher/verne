# The rows on strings, each definition without its mark: does one of the calls throw?
include(joinpath(@__DIR__, "unmarked.jl"))
const ROWS = Dict(Base.split(l, '\t')[1] => l for l in eachline(ARGS[1]))
u(n) = unmarked(ROWS[string(n)])[4]
const U = Dict(n => u(n) for n in (26, 29, 30, 31, 32, 33, 35, 36, 39, 40, 43, 44, 45))
const BYTES = UInt8[0x00, 0x41, 0x7f, 0x80, 0x9f, 0xa9, 0xbf, 0xc0, 0xc3, 0xdf, 0xe0, 0xe2, 0xed, 0xef, 0xf0, 0xf4, 0xf7, 0xf8, 0xff]
all_strings() = (String(collect(t)) for n in 0:4 for t in Iterators.product(ntuple(_ -> n <= 2 ? (0x00:0xff) : BYTES, n)...))
whole(s, i, n) = isvalid(s, i) && (i + n > ncodeunits(s) || isvalid(s, i + n))
mutable struct Tally; calls::Int; throws::Int; whole::Int; first::Any; kinds::Set{String}; end
Tally() = Tally(0, 0, 0, nothing, Set{String}())
function note(t, f::F, w::Bool, args...) where F
    t.calls += 1
    try f(args...) catch e
        t.throws += 1; t.whole += w; t.first === nothing && (t.first = args)
        push!(t.kinds, string(nameof(typeof(e))))
    end
    nothing
end
const T = Dict(n => Tally() for n in keys(U))
function strings(f26, f29, f30, f33, f39, f45, f43, f44)
    for s in all_strings()
        note(T[29], f29, true, s); note(T[30], f30, true, s); note(T[33], f33, true, s); note(T[39], f39, true, s); note(T[45], f45, true, s)
        note(T[26], f26, true, 'a', s); note(T[26], f26, true, 'é', s)
        for b in ("", "A", "\xc3", "\xa9", "é"); note(T[43], f43, true, s, b); note(T[44], f44, true, s, b); end
    end
end
function pieces(f26, f35, f36, f40, f45, f43, f44)
    for s in all_strings(), i in 1:ncodeunits(s), n in 0:ncodeunits(s)-i+1
        n == ncodeunits(s) && continue
        p = Base.raw_substring(s, i, n); w = whole(s, i, n)
        note(T[35], f35, w, p); note(T[36], f36, w, p); note(T[40], f40, w, p); note(T[45], f45, w, p)
        note(T[26], f26, w, 'a', p); note(T[26], f26, w, 'é', p)
        for b in ("", "A", "\xc3", "\xa9"); note(T[43], f43, w, p, b); note(T[44], f44, w, p, b); end
    end
end
get(ARGS, 2, "") == "pieces" || strings(U[26], U[29], U[30], U[33], U[39], U[45], U[43], U[44])
println("on whole strings"); for n in sort!(collect(keys(T))); t = T[n]; t.calls > 0 && println(n, " calls ", t.calls, ", throws ", t.throws, " ", t.first, " ", t.kinds); T[n] = Tally(); end
pieces(U[26], U[35], U[36], U[40], U[45], U[43], U[44])
println("on pieces"); for n in sort!(collect(keys(T))); t = T[n]; t.calls > 0 && println(n, " calls ", t.calls, ", throws ", t.throws, ", of these on pieces between characters ", t.whole, " ", t.first === nothing ? "" : join((x isa AbstractString ? "bytes " * bytes2hex(codeunits(String(x))) * (x isa SubString ? " of " * bytes2hex(codeunits(x.string)) : "") : repr(x) for x in t.first), ", "), " ", t.kinds); end
# 31, 32: they may throw, but always end and answer the same; every index from -1 to n+2
function ranges(f31, f32)
    calls = 0; odd = 0
    for s in all_strings()
        ncodeunits(s) == 2 && rand() > 0.02 && continue
        n = ncodeunits(s)
        for i in -1:n+2, j in -1:n+2
            a = try f31(s, i, j) catch e; nameof(typeof(e)) end; b = try f31(s, i, j) catch e; nameof(typeof(e)) end
            c = try f32(s, i, j, 9) catch e; nameof(typeof(e)) end
            calls += 1; a === b || (odd += 1)
        end
    end
    println("31, 32: ", calls, " calls each, all ended; other answers the second time: ", odd)
end
ranges(U[31], U[32])
