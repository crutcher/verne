# The refuted rows of marks-1.14.0-rc2.tsv, each shown false by a call, for each setting that a call can show false.
#
#   julia --startup-file=no --compile=min refuted.jl
#
# `--compile=min` interprets, so that no claim is used and a body does what it says. A line a row and a setting:
# file, line, function, setting, and what had to be added first: `alone` (nothing), or the generic function that
# the program adds a method to. The part `alone` runs before any method is added.
where_is(m::Method) = (replace(String(m.file), r"^.*/base/|^\./" => ""), Int(m.line), String(m.name))
say(at, setting, needs) = println(join((at..., setting, needs), '\t'))
throws(f, a...) = try Base.invokelatest(f, a...); false catch; true end
at(f, a...) = where_is(which(f, Base.typesof(a...)))

# nothrow: an argument that the signature admits and the body refuses.
for (f, a) in (
        (Base.HashArrayMappedTries.init_hamt, (Int, Int, 1.5, 2)),
        (Base.__unsafe_string!, (nothing, "abc", 1)),
        (Base.__unsafe_string!, (nothing, :abc, 1)),
        (Base.merge_types, ((:x,), NamedTuple{(),Tuple{}}, NamedTuple{(),Tuple{}})),
        (Base._has_ancestor_typename, (1.5, Int.name)),
        (typeintersect, (1.5, Int)),
        (Base.morespecific, (1.5, Int)),
        (Base._compute_eltype, (Tuple{1,T} where T,)))
    throws(f, a...) && say(at(f, a...), "nothrow", "alone")
end

# consistent: the same arguments (`===`), another answer.
setprecision(BigFloat, 2); x = Base.lessrational(25 // 8, π); setprecision(BigFloat, 256)
x === Base.lessrational(25 // 8, π) || say(at(Base.lessrational, 25 // 8, π), "consistent", "alone")
setprecision(BigFloat, 20); x = rationalize(Int, π); setprecision(BigFloat, 256)
x === rationalize(Int, π) || say(at(rationalize, Int, π), "consistent", "alone")
struct Two; a::Int8; b::Int; end
const INDEX = big(1)
x = fieldoffset(Two, INDEX); Base.GMP.MPZ.set_si!(INDEX, 2)
x === fieldoffset(Two, INDEX) || say(at(fieldoffset, Two, INDEX), "consistent", "alone")

# noub: `__safe_setindex!` writes at the index that it is given, checked nowhere. One past the length and inside
# the memory, so that the program stays whole: the write is seen there, beyond the vector's end.
v = sizehint!(Any[1], 8; shrink = false)
Base.__safe_setindex!(v, :beyond, 2)
length(v) == 1 && length(v.ref.mem) >= 2 && v.ref.mem[2] === :beyond && say(at(Base.__safe_setindex!, v, :x, 2), "noub", "alone")
# `__safe_getindex` is `getfield(t, i, false)`, and Julia's help leaves that undefined for an index outside the tuple.
# Compiled, it returns whatever is there. Interpreted, the read is checked all the same, which shows it's outside.
throws(Base.__safe_getindex, (1,), 5) && say(at(Base.__safe_getindex, (1,), 5), "noub", "alone")
# `log_proc1` reads its table past the end for an F outside 1 to 2, so its answer isn't near the logarithm's.
# The claim is on the read, inside the method.
for F in (Float64, Float32)
    near(x) = abs(Base.Math.log_proc1(F(1), F(0), F(x), F(0)) - log(F(x))) < 1e-3
    near(2) && !near(2 + 1 / 128) && say(at(Base.Math.log_proc1, F(1), F(0), F(2), F(0)), "noub", "alone")
end

# terminates_globally: an iterator that never ends is read for as long as it lasts, here to its 10^6th element.
const READ = Ref(0)
endless = Iterators.map(i -> (READ[] += 1; READ[] < 10^6 ? 0x01 : error("enough")), Iterators.repeated(0x01))
throws(Base.hash_bytes, endless, UInt64(0), Base.HASH_SECRET) && READ[] == 10^6 &&
    say(at(Base.hash_bytes, endless, UInt64(0), Base.HASH_SECRET), "terminates_globally", "alone")

# From here a program adds methods, each of which has an effect: it counts.
const COUNT = Ref(0); const STOP = Ref(false)
struct Celsius; t::Float64; end
Base.convert(::Type{Float64}, c::Celsius) = (COUNT[] += 1; c.t)
struct Index <: Integer; i::Int; end
Base.convert(::Type{Int32}, x::Index) = (COUNT[] += 1; Int32(x.i))
counts(f, a...) = (COUNT[] = 0; Base.invokelatest(f, a...); COUNT[] > 0)
D = Base.PersistentDict(1.0 => 1.0)
for (f, a) in (
        (getindex, (Float64, Celsius(1.0))),
        (Base.KeyValue.set, (D, 2.0, Celsius(1.0))),
        (fieldoffset, (Two, Index(1))))
    try counts(f, a...) && say(at(f, a...), "effect_free", "convert") catch e; println("no answer: ", f, " ", e) end
end

# A map made from a pair takes the pair apart, and a program may say how its own is taken apart.
Base.indexed_iterate(p::Pair{Celsius,Int}, i::Int, state = 1) = (COUNT[] += 1; (getfield(p, i), i + 1))
counts(Base.HashArrayMappedTries.HAMT{Celsius,Int}, Celsius(1.0) => 1) &&
    say(at(Base.HashArrayMappedTries.HAMT{Celsius,Int}, Celsius(1.0) => 1), "effect_free", "indexed_iterate")

struct Shape; code::Int; end
struct One end
struct Param{T}; x::T; y::Int8; end
for T in (Shape, One, Param, Param{Int}, Tuple{Shape,Int}, Union{Shape,Int})
    @eval Base.getproperty(T::Type{$T}, s::Symbol) = (COUNT[] += 1; STOP[] && error("no property"); getfield(T, s))
end
const TT = Tuple{Shape,Int}; const UU = Union{Shape,Int}
for (f, a) in (
        (Base._compute_eltype, (TT,)), (Base._has_ancestor_typename, (Shape, Int.name)),
        (typejoin, (Shape, Vector{Int})), (typejoin, (Shape, Int, String)), (typejoin, (Shape, Int, String, Char)),
        (Base.typejoin_union_tuple, (Tuple{UU,Int},)), (Base.typesplit, (UU, Int)),
        (Base.tailjoin, (Core.svec(Shape, Vector{Int}), 1)), (supertype, (Shape,)), (supertype, (Param,)),
        (ismutable, (Shape(1),)), (ismutabletype, (Shape,)), (Base.datatype_hashiddenfields, (Shape,)),
        (isstructtype, (Shape,)), (isprimitivetype, (Shape,)), (isbitstype, (Shape,)), (isdispatchtuple, (TT,)),
        (Base.datatype_ismutationfree, (Shape,)), (Base.datatype_isidentityfree, (Shape,)), (isconcretetype, (Shape,)),
        (isabstracttype, (Shape,)), (Base.issingletontype, (One,)), (fieldcount, (Shape,)), (fieldtypes, (Shape,)),
        (isconst, (Shape, 1)), (isconst, (Shape, :code)), (Base.isfieldatomic, (Shape, 1)),
        (Base.isfieldatomic, (Shape, :code)), (Base.datatype_alignment, (Shape,)), (Base.aligned_sizeof, (Shape,)),
        (Base.datatype_haspadding, (Shape,)), (Base.datatype_isbitsegal, (Shape,)), (Base.datatype_nfields, (Shape,)),
        (Base.datatype_npointers, (Shape,)), (Base.datatype_pointerfree, (Shape,)),
        (Base.datatype_fielddesc_type, (Shape,)), (Base.datatype_arrayelem, (Shape,)),
        (Base.datatype_layoutsize, (Shape,)), (Base.array_subpadding, (Int, Shape)),
        (Base.struct_subpadding, (Int, Shape)), (Base.packedsize, (Shape,)), (Base.ispacked, (Shape,)),
        (Base.has_bit_padding, (Shape,)), (Base.unwrap_unionall, (Param,)), (Base.rewrap_unionall, (Int, Param)),
        (Base.rewrap_unionall, (Vararg{Int}, Param)), (Base._front_type, (TT,)), (Base.tuple_type_tail, (TT,)),
        (Base.tuple_type_cons, (Int, TT)), (Base.parameter_upper_bound, (Param, 1)), (Base.isvatuple, (TT,)))
    STOP[] = false
    counts(f, a...) && say(at(f, a...), "effect_free", "getproperty")
    STOP[] = true
    m = which(f, Base.typesof(a...))
    Base.decode_effects_override(m.purity).nothrow && throws(f, a...) && say(at(f, a...), "nothrow", "getproperty")
    STOP[] = false
end

# The claims that the survey of annotations found false (docs/frontier/research/annotations.md).
# True if `f` threw the error that its own iterator, conversion or method gives at its 10^5th step.
const STEPS = Ref(0)
step!() = (STEPS[] += 1) > 10^5 ? error("still going") : true
never(f, a...) = (STEPS[] = 0; throws(f, a...) && STEPS[] > 10^5)
# Julia run as a program normally runs, or interpreted, for what can't be seen from inside this one.
child(flags, code) = `$(joinpath(Sys.BINDIR, Base.julia_exename())) --startup-file=no $flags -e $code`

# nothrow: two keys with one `objectid`. For 64-bit numbers it is an invertible mix of the bits, with the type's number
# added by an exclusive or, so that the partner of a key can be computed.
mix(k) = (k = ~k + (k << 21); k ⊻= k >> 24; k *= 265; k ⊻= k >> 14; k *= 21; k ⊻= k >> 28; k + (k << 31))
inverse(m) = (x = m; for _ in 1:6; x *= 2 - m * x; end; x)
unshift(y, s) = (x = y; for _ in 1:64; x = y ⊻ (x >> s); end; x)
function unmix(k)
    k = unshift(k * inverse(UInt(1) << 31 + 1), 28)
    k = unshift(k * inverse(UInt(21)), 14)
    k = unshift(k * inverse(UInt(265)), 24)
    (k + 1) * inverse(UInt(1) << 21 - 1)
end
const TWIN = unmix(objectid(1) ⊻ objectid(UInt(0)) ⊻ mix(UInt(0)))
const DICT = Base.PersistentDict{Any,String}(1 => "one")
objectid(TWIN) == objectid(1) && throws(Base.KeyValue.set, DICT, TWIN, "x") &&
    say(at(Base.KeyValue.set, DICT, TWIN, "x"), "nothrow", "alone")

# nothrow: a piece that starts or ends inside a character.
const TAIL = Base.raw_substring("é", 2, 1); const HEAD = Base.raw_substring("é", 1, 1)
throws(in, 'a', TAIL) && say(at(in, 'a', TAIL), "nothrow", "alone")
throws(textwidth, HEAD) && say(at(textwidth, HEAD), "nothrow", "alone")

# effect_free: the scheduler's random state is stepped.
let before = Base.Partr.get_ptls_rng()
    Base.Partr.rand_ptls(0x00000005)
    before == Base.Partr.get_ptls_rng() || say(at(Base.Partr.rand_ptls, 0x00000005), "effect_free", "alone")
end

# noub: `@inbounds` turns `codeunit`'s check off, so the claim would have to be `:noub_if_noinbounds`. It is seen
# compiled: the byte behind the string's end is read.
readchomp(child(`--compile=yes`, "f(s) = @inbounds codeunit(s, 2); print(f(Base.inferencebarrier(\"a\")::String))")) == "0" &&
    say(at(codeunit, "a", 2), "noub", "alone")
# noub: below 2^-11 the table is read in front of its start, and the answer is wrong.
Base.Math.paynehanek(0x1p-12)[2].hi ≈ 0x1p-12 || say(at(Base.Math.paynehanek, 0x1p-12), "noub", "alone")

# terminates_locally: what `prepend!` reads grows with what it writes.
let v = [1, 2, 3], g = (step!() ? x : x for x in v)
    never(prepend!, v, g) && say(at(Base._prepend!, v, Base.IteratorSize(g), g), "terminates_locally", "alone")
end
# terminates_locally: with a second argument of 0 the loop is at `a = 1, b = 0` for good. A call still running after
# 20 seconds is taken as one that doesn't end.
let p = run(child(`--compile=min`, "Base._gcd(1, 0)"); wait = false)
    timedwait(() -> !process_running(p), 20.0) === :timed_out &&
        (kill(p, Base.SIGKILL); say(at(Base._gcd, 1, 0), "terminates_locally", "alone"))
end

# From here a program adds methods again.
# noub: a key's `isequal` makes the dictionary's table shorter while it is searched. Interpreted, the read behind the new
# table is checked, which shows it's outside.
struct Key; id::Int; end
const TABLE = Dict{Key,Int}()
const SHRINK = Ref(false)
Base.hash(::Key, h::UInt) = UInt(100)
Base.isequal(a::Key, b::Key) = (SHRINK[] && (SHRINK[] = false; empty!(TABLE); Base.rehash!(TABLE, 16)); a.id == b.id)
for i in 1:100; TABLE[Key(i)] = i; end
SHRINK[] = true
try
    Base.ht_keyindex(TABLE, Key(0))
catch e
    e isa BoundsError && length(TABLE.slots) == 16 && say(at(Base.ht_keyindex, TABLE, Key(0)), "noub", "isequal")
end

# terminates_locally: an "irrational" number that is a fraction, compared with that fraction.
struct Half <: AbstractIrrational end
Base.Float64(::Half) = 0.5
Base.BigFloat(::Half; precision = 256) = precision > 10^6 ? error("still going at $precision bits") : BigFloat(1 // 2; precision)
throws(<, Half(), big(1) // 2) && say(at(<, Half(), big(1) // 2), "terminates_locally", "BigFloat")

# terminates_globally: the program's own integer, whose conversion never ends, and its own array.
struct Slow <: Integer end
slow() = while true; step!(); end
Base.Int(::Slow) = slow()
Base.convert(::Type{UInt}, ::Slow) = slow()
Base.rem(::Slow, ::Type{UInt}) = slow()
struct Bytes <: AbstractVector{UInt8} end
Base.size(::Bytes) = (3,)
Base.getindex(::Bytes, ::Int) = slow()
let m = Memory{UInt8}(undef, 8), p = pointer(m)
    GC.@preserve m for (f, a, needs) in (
            (Base.memcpy, (p, p, Slow()), "convert"), (Base.memmove, (p, p, Slow()), "convert"),
            (Base.memset, (p, 0, Slow()), "convert"), (Base.memcmp, (p, p, Slow()), "rem"))
        never(f, a...) && say(at(f, a...), "terminates_globally", needs)
    end
end
never(insert!, [1, 2, 3], Slow(), 4) && say(at(Base._growat!, [1, 2, 3], Slow(), 1), "terminates_globally", "Int")
never(Base.hash_bytes, Bytes(), UInt64(0), Base.HASH_SECRET) &&
    say(at(Base.hash_bytes, Bytes(), UInt64(0), Base.HASH_SECRET), "terminates_globally", "getindex")

# effect_free, terminates_globally: `Rational{T}(π)` runs `T`'s own `rationalize` (#4080).
struct Small <: Integer; n::Int8; end
const HANG = Ref(false)
function Base.rationalize(::Type{Small}, x::BigFloat; tol = 0)
    HANG[] && slow()
    COUNT[] += 1
    Rational{Small}(rationalize(Int8, x; tol))
end
Base.BigFloat(r::Rational{Small}) = BigFloat(numerator(r).n // denominator(r).n)
counts(Rational{Small}, π) && say(at(Rational{Small}, π), "effect_free", "rationalize")
HANG[] = true
never(Rational{Small}, π) && say(at(Rational{Small}, π), "terminates_globally", "rationalize")
