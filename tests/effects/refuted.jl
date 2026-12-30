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
