# Operations of eval's driver, for oracle.jl: Julia's builtins called by name on Int64, Bool, Float64,
# integers of other widths and nothing, with what they print.

# The names eval's driver calls, by index: `builtins.tsv`'s rows flagged `fuzz`, in table order (#1766), the
# same rows the driver's generated `names.rt` lists.
const NAMES = let root = dirname(dirname(dirname(@__DIR__))),
        eval_dir = readchomp(`bun $(joinpath(root, "tools", "typescript", "src", "crate_dirs.ts")) eval`),
        rows = split.(readlines(joinpath(root, eval_dir, "builtins.tsv"))[2:end], '\t')
    [String(r[2]) for r in rows if length(r) == 8 && "fuzz" in split(r[8], ',')]
end

# Tags 4 to 12 are integers of other widths (#1645), as the driver's `value` makes them. Tags 19 and 20 are
# `BigInt`s (#1450): the word as an `Int64`'s value, and that times 2^64 plus the word.
const WIDE = (UInt8, Int8, UInt16, Int16, UInt32, Int32, UInt64)
# Tags 13 to 18 are the kinds a builtin for numbers must not answer for (#2057): a symbol, a type, a tuple,
# a range, an instance of a struct with no fields, and a function.
struct DifftestS end
difftest_f() = 0
value(tag, w) = tag == 13 ? :s : tag == 14 ? Int64 : tag == 15 ? (reinterpret(Int64, UInt64(w)), isodd(w)) :
    tag == 16 ? (1:Int64(w % 4)) : tag == 17 ? DifftestS() : tag == 18 ? difftest_f : tag == 0 ? reinterpret(Int64, UInt64(w)) : tag == 1 ? isodd(w) : tag == 3 ? reinterpret(Float64, UInt64(w)) :
    4 <= tag <= 10 ? UInt64(w) % WIDE[tag - 3] : tag == 11 ? Int128(reinterpret(Int64, UInt64(w))) :
    tag == 12 ? (UInt128(w) << 64) | UInt128(w) : tag == 19 ? BigInt(reinterpret(Int64, UInt64(w))) :
    tag == 20 ? (BigInt(reinterpret(Int64, UInt64(w))) << 64) + w : nothing

include(joinpath(@__DIR__, "programs.jl"))

# An integer of another width than `Int64`'s (#1645), and one that no `Int64` holds. Verne refuses: one with
# a float, unless each such integer fits an `Int64`; `/` of two integers, unless both do; `Float64` of one that doesn't;
# and `^` of one, with any number. A fold of three (`+`, `*`, `&`, `|`, `xor`, `⊻`) refuses where a step does.
# `typemax`, `typemin`, `floatmax` and `floatmin` take one argument (#2605), and `round`, `trunc`, `floor` and
# `ceil` a type first (#2609): of two numbers, Verne's `MethodError` is rc1's, whatever their widths, so the
# float rule isn't theirs.
const OTHER_WIDTH = Union{UInt8, Int8, UInt16, Int16, UInt32, Int32, UInt64, Int128, UInt128}
nofit(x) = x isa OTHER_WIDTH && !(typemin(Int64) <= x <= typemax(Int64))
const SCALAR = (length, getindex, first, last, iterate, lastindex, firstindex)
# `typemax` and its kin, and `round` and its kin, of two arguments have no method, whatever their types (#2605, #2609).
const NOT_ARITH = (===, !==, println, print, throw, Char, Float64, Int64, Bool, ^, typemax, typemin, floatmax, floatmin, round, trunc, floor, ceil, SCALAR...)
function refused_pair(f, x, y)
    # A `BigInt` with any number is `unsupported_big`'s to refuse: its `/` and its step with a float give a
    # `BigFloat`, by promotion, whatever the other's width (#1450's layer 6).
    (x isa BigInt || y isa BigInt) && return false
    any(g -> f === g, NOT_ARITH) && return f === (^) && x isa Number && y isa Number && (x isa OTHER_WIDTH || y isa OTHER_WIDTH)
    (x isa Float64 || y isa Float64) && (nofit(x) || nofit(y)) && return true
    # `/` converts each integer to a float at its own type (#2166): Verne has it where an `Int64` holds each.
    f === (/) && x isa Integer && y isa Integer && (nofit(x) || nofit(y))
end
const NARY = (+, *, &, |, xor)
function unsupported_width(f, args)
    length(args) == 1 && return f === Float64 && nofit(args[1])
    length(args) == 2 && return refused_pair(f, args...)
    if length(args) == 3 && any(g -> f === g, NARY)
        refused_pair(f, args[1], args[2]) && return true
        r = try f(args[1], args[2]) catch; return false end
        return refused_pair(f, r, args[3])
    end
    false
end

# What Verne refuses of a call with a `BigInt` (#1450, eval's `big_refusal` and `bigs`): `big`, `BigInt` or
# `BigFloat` of other than one integer or float (`big` of a float is a `BigFloat`, #1450's layer 5b); a
# collection's operation on one; any operation but the arithmetic, the comparisons and those that only read
# one; a comparison of one argument (a function, as of other numbers); and of the arithmetic, a step with a float that isn't `+ - * /` or a comparison (#1450's layer 6), a shift of a machine integer
# by a `BigInt`, a left shift by 2^24 bits or more (rc1 runs out of memory), and a step with no number.
const BIG_READS = (==, !=, ===, !==, println, print, tuple, typeof, isa, string, repr, getfield, throw)
const BIG_ARITH = (+, -, *, div, rem, mod, fld, cld, &, |, xor, <<, >>, >>>, <, <=, >, >=, ~, /)
const SHIFTS = (<<, >>, >>>)
function big_step_refused(f, x, y)
    x isa BigInt || y isa BigInt || return false
    if x isa Integer && y isa Integer
        f === (~) && return false
        if any(g -> f === g, SHIFTS)
            x isa BigInt || return true
            up = (f === (<<)) == (y >= 0)
            return up && abs(big(y)) >= 2^24
        end
        return false
    end
    (x isa Float64 || y isa Float64) && return !any(g -> f === g, (<, <=, >, >=, +, -, *, /))
    true
end
# Eval's `width_handled` (#3605): a number or a range takes an index of any integer type.
width_handled(f, args) = f === getindex && length(args) >= 2 && args[1] isa Union{Real, UnitRange} && !(args[1] isa Union{BigInt, BigFloat})

function unsupported_big(f, args)
    if f === big || f === BigInt || f === BigFloat
        length(args) == 1 || return true
        a = args[1]
        return !(a isa Integer || a isa Float64)
    end
    any(a -> a isa BigInt, args) || return false
    any(g -> f === g, BIG_READS) && return false
    any(g -> f === g, SCALAR) && return !width_handled(f, args)
    any(g -> f === g, BIG_ARITH) || return true
    length(args) == 1 && return any(g -> f === g, (<, <=, >, >=))
    length(args) == 2 && return big_step_refused(f, args...)
    if length(args) == 3 && any(g -> f === g, NARY)
        big_step_refused(f, args[1], args[2]) && return true
        r = try f(args[1], args[2]) catch; return false end
        return big_step_refused(f, r, args[3])
    end
    false
end

# `codeunit` and `codepoint` of anything but a string and an index, or a character, which the driver's
# values never are; an integer type's constructor (#1645) of anything but one integer (a float isn't supported
# yet, #1868, and Julia's `MethodError` for the rest lists Base's constructors, as `Char`'s does).
unsupported_widths(f, args) = f === codeunit || f === codepoint ||
    (any(t -> f === t, Base.uniontypes(OTHER_WIDTH)) && !(length(args) == 1 && args[1] isa Integer))

# `typemax`, `typemin`, `floatmax` and `floatmin` of a struct's instance (#2605): Verne refuses it, since the
# struct may be a `Real` of the program's, whose `MethodError` names its type, not the instance.
unsupported_bounds(f, args) = any(g -> f === g, (typemax, typemin, floatmax, floatmin)) && length(args) == 1 && args[1] isa DifftestS

# `round`, `trunc`, `floor` and `ceil` (#2609) that Verne refuses: of no number, or to a type of no number, whose
# `MethodError` names a `RoundingMode`; and `trunc(Int64, x)` past the range, whose `InexactError` names one.
function unsupported_round(f, args)
    any(g -> f === g, (round, trunc, floor, ceil)) || return false
    length(args) == 1 && return !(args[1] isa Number)
    length(args) == 2 && args[1] isa Type || return false
    !(args[2] isa Number) && return true
    f === trunc && args[1] === Int64 && args[2] isa Float64 && return !(-0x1p63 <= args[2] < 0x1p63)
    false
end

# `Char` of anything but one integer or `Float64` (#1643): Verne refuses it, since Julia's
# `MethodError` lists Base's constructors, one of them at a path in Julia's installation.
unsupported_char(f, args) = f === Char && !(length(args) == 1 && args[1] isa Union{Int64, Bool, Float64, OTHER_WIDTH})

# `Float64`, `Int64` or `Bool` that Verne refuses (#1649, #1682): eval's `Candidates` lists every call of
# values of the kinds its tables know, but not one with a struct's instance (whose type may be under
# `Number`) or, among others, an integer of another width (#1645), nor of a character alone, whose list
# names a standard library's file.
unsupported_conversion(f, args) = any(t -> f === t, (Float64, Int64, Bool)) &&
    (any(a -> a isa DifftestS, args) || (length(args) != 1 && any(a -> a isa OTHER_WIDTH, args)) ||
     (length(args) == 1 && args[1] isa AbstractChar))

# What `firstindex`, `lastindex` and `iterate` refuse of their second argument (eval's `index_end`, `range_iter`
# and `tuple_iter`): a dimension below 1, or a range's that is no `Int64` or `Bool` (Julia's errors there name
# types Verne doesn't have); a range's or a tuple's state that is no `Int64`.
const NO_SCALAR = Union{Symbol, Type, Function, DifftestS, Tuple, Nothing}
function unsupported_second(f, args)
    length(args) == 2 || return false
    x, d = args
    if f === firstindex || f === lastindex
        x isa NO_SCALAR && return false
        return d isa Union{Int64, Bool} ? d <= 0 : x isa UnitRange
    end
    f === iterate && x isa Union{UnitRange, Tuple} && !(d isa Int64)
end

# A range indexed by several indices, one a range (eval's `index_many`): an array in Julia, or a `BoundsError`.
unsupported_many(f, args) = f === getindex && length(args) == 3 && args[1] isa UnitRange &&
    any(x -> x isa UnitRange, args[2:3])

# A range indexed by a function, the first index that isn't an `Int64`: Julia's `ArgumentError` names a
# function of Main with its module (`Main.f`), which Verne's function values don't know (#2341).
function unsupported_index(f, args)
    f === getindex && length(args) >= 2 && args[1] isa UnitRange || return false
    k = findfirst(x -> !(x isa Int64), args[2:end])
    k !== nothing && args[1 + k] isa Function
end

# Calls Julia has a method for (or an error of its own) that Verne refuses, as eval's `kind_refusing` and
# `unary` say (#2057): an index, count or state of another width, unless `width_handled`; `T[…]`;
# `!f`; `rem(x, T)` and `mod(x, T)`; `-`, `/` and `mod` with a range, `+` and `*` with one among their arguments.
arg_kind(x) = x isa UnitRange ? 1 : x isa Type ? 3 : x isa Function ? 2 : x isa Symbol ? 4 : x isa OTHER_WIDTH ? 5 : 0
function unsupported_kinds(f, args)
    a, b, c = (i <= length(args) ? arg_kind(args[i]) : 9 for i in 1:3)
    is(fs...) = any(g -> f === g, fs)
    (is(SCALAR...) && !width_handled(f, args) && (b == 5 || c == 5)) || (f === getindex && a == 3) ||
        (f === (!) && length(args) == 1 && a == 2) || (is(rem, mod) && b == 3) ||
        (is(-, mod, /) && (a == 1 || b == 1)) || (is(+, *) && any(x -> x isa UnitRange, args))
end

# The functions of a `seq` line (#2057), as the driver's `seq_name` lists them: what a collection answers.
# They are builtins that `call`'s names (the table's `fuzz` rows) leave out.
const SEQ_NAMES = ["length", "getindex", "first", "last", "iterate", "lastindex", "firstindex"]
seq(k, n, t1, v1, t2, v2, t3, v3) = call_of(getfield(Base, Symbol(SEQ_NAMES[k + 1])), n, t1, v1, t2, v2, t3, v3)
call(k, n, t1, v1, t2, v2, t3, v3) = call_of(getfield(Base, Symbol(NAMES[k + 1])), n, t1, v1, t2, v2, t3, v3)

function call_of(f, n, t1, v1, t2, v2, t3, v3)
    # A tuple: an array would promote a Bool among Int64s.
    args = (value(t1, v1), value(t2, v2), value(t3, v3))[1:min(n, 3)]
    unsupported_big(f, args) && return "Unsupported -"
    # `===` and `!==` of two `BigInt`s compare their integers in Verne, their addresses in rc1: the
    # maintainer's decision on #1450 (option (B)), so the oracle answers as Verne decided.
    if (f === (===) || f === (!==)) && length(args) == 2 && all(a -> a isa BigInt, args)
        f = f === (===) ? (==) : (!=)
    end
    unsupported_kinds(f, args) && return "Unsupported -"
    unsupported_second(f, args) && return "Unsupported -"
    unsupported_many(f, args) && return "Unsupported -"
    unsupported_index(f, args) && return "Unsupported -"
    unsupported_power(f, args) && return "Unsupported -"
    unsupported_char(f, args) && return "Unsupported -"
    unsupported_bounds(f, args) && return "Unsupported -"
    unsupported_round(f, args) && return "Unsupported -"
    unsupported_conversion(f, args) && return "Unsupported -"
    unsupported_width(f, args) && return "Unsupported -"
    unsupported_widths(f, args) && return "Unsupported -"
    io = IOBuffer()
    result = try
        f === println ? println(io, args...) : f === print ? print(io, args...) : f(args...)
    catch e
        # An `ArgumentError` with its message in hex, as the driver writes it (#2341); a value `throw` threw,
        # `Thrown:` and its `repr` in hex, its names as the oracle's module sees them, as a program's Main does (#2732).
        f === throw && length(args) == 1 ? Symbol("Thrown:" * bytes2hex(codeunits(repr(e; context = :module => @__MODULE__)))) :
        e isa DivideError ? :DivideError : e isa MethodError ? :MethodError : e isa InexactError ? :InexactError :
            e isa DomainError ? :DomainError : e isa Base.InvalidCharError ? :InvalidCharError :
            e isa Base.CodePointError ? :CodePointError :
            e isa ArgumentError ? Symbol("ArgumentError:" * bytes2hex(codeunits(e.msg))) : nameof(typeof(e))
    end
    printed = take!(io)
    # Which NaN a fold of three or more gives when NaNs meet isn't stable (LLVM may commute the
    # additions): `fnan` here and in the driver.
    shown = result isa Symbol ? string(result) : (length(args) >= 3 && result isa Float64 && isnan(result)) ? "fnan" : show_value(result)
    shown * " " * (isempty(printed) ? "-" : bytes2hex(printed))
end

# A float literal's value: `f` and its bits in hex; `error` where Julia's parser refuses it; an integer as
# `show_value` gives it, and a Float32 literal, which M4 doesn't support yet, as `Unsupported`.
function floatlit(t)
    v = try
        include_string(Module(), text_of(t))
    catch e
        e = e isa LoadError ? e.error : e
        e isa Base.Meta.ParseError ? (return "error") : rethrow()
    end
    v isa Float64 ? "f" * string(reinterpret(UInt64, v), base = 16) : show_value(v)
end

# The float intrinsics (#1539), each called compiled from a closure (Julia's interpreter calls C for an
# intrinsic instead, with other NaNs), in the order of the driver's `intrinsic_name`.
const INTRINSICS = [
    (a, b, c) -> Core.Intrinsics.add_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.sub_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.mul_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.div_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.neg_float(f64(a)),
    (a, b, c) -> Core.Intrinsics.abs_float(f64(a)),
    (a, b, c) -> Core.Intrinsics.copysign_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.sqrt_llvm(f64(a)),
    (a, b, c) -> Core.Intrinsics.ceil_llvm(f64(a)),
    (a, b, c) -> Core.Intrinsics.floor_llvm(f64(a)),
    (a, b, c) -> Core.Intrinsics.trunc_llvm(f64(a)),
    (a, b, c) -> Core.Intrinsics.rint_llvm(f64(a)),
    (a, b, c) -> Core.Intrinsics.fma_float(f64(a), f64(b), f64(c)),
    (a, b, c) -> Core.Intrinsics.muladd_float(f64(a), f64(b), f64(c)),
    (a, b, c) -> Core.Intrinsics.fptosi(Int64, f64(a)),
    (a, b, c) -> Core.Intrinsics.sitofp(Float64, reinterpret(Int64, UInt64(a))),
    (a, b, c) -> Core.Intrinsics.bitcast(Int64, f64(a)),
    (a, b, c) -> Core.Intrinsics.bitcast(Float64, reinterpret(Int64, UInt64(a))),
    (a, b, c) -> Core.Intrinsics.have_fma(Float64),
    (a, b, c) -> Core.Intrinsics.eq_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.ne_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.lt_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.le_float(f64(a), f64(b)),
    (a, b, c) -> Core.Intrinsics.fpiseq(f64(a), f64(b)),
]
intr(k, a, b, c) = show_value(INTRINSICS[k + 1](a, b, c))

# The integer intrinsics (#2733), in the order of the driver's `int_intrinsic_name`, each called compiled from
# a closure. Verne refuses what `int_refused` says, as eval's `int_intrinsics` does: an operand that is no
# integer or `Bool`; on `Bool`s, the divisions, `slt_int`, `sle_int`, the shifts and `checked_*`, where C's eight bits and compiled
# code's one bit answer differently; and a division by zero or of signed `typemin` by -1. Operands of two
# types are rc1's `ErrorException`, compiled as at top level.
const INT_INTRINSICS = [
    (a, b) -> Core.Intrinsics.add_int(a, b), (a, b) -> Core.Intrinsics.sub_int(a, b),
    (a, b) -> Core.Intrinsics.mul_int(a, b), (a, b) -> Core.Intrinsics.and_int(a, b),
    (a, b) -> Core.Intrinsics.or_int(a, b), (a, b) -> Core.Intrinsics.xor_int(a, b),
    (a, b) -> Core.Intrinsics.sdiv_int(a, b), (a, b) -> Core.Intrinsics.udiv_int(a, b),
    (a, b) -> Core.Intrinsics.srem_int(a, b), (a, b) -> Core.Intrinsics.urem_int(a, b),
    (a, b) -> Core.Intrinsics.eq_int(a, b), (a, b) -> Core.Intrinsics.ne_int(a, b),
    (a, b) -> Core.Intrinsics.slt_int(a, b), (a, b) -> Core.Intrinsics.ult_int(a, b),
    (a, b) -> Core.Intrinsics.sle_int(a, b), (a, b) -> Core.Intrinsics.ule_int(a, b),
    (a, b) -> Core.Intrinsics.neg_int(a), (a, b) -> Core.Intrinsics.not_int(a),
    (a, b) -> Core.Intrinsics.shl_int(a, b),
    (a, b) -> Core.Intrinsics.lshr_int(a, b),
    (a, b) -> Core.Intrinsics.ashr_int(a, b),
    (a, b) -> Core.Intrinsics.checked_sadd_int(a, b),
    (a, b) -> Core.Intrinsics.checked_uadd_int(a, b),
    (a, b) -> Core.Intrinsics.checked_ssub_int(a, b),
    (a, b) -> Core.Intrinsics.checked_usub_int(a, b),
    (a, b) -> Core.Intrinsics.checked_smul_int(a, b),
    (a, b) -> Core.Intrinsics.checked_umul_int(a, b),
    (a, b) -> Core.Intrinsics.checked_sdiv_int(a, b),
    (a, b) -> Core.Intrinsics.checked_udiv_int(a, b),
    (a, b) -> Core.Intrinsics.checked_srem_int(a, b),
    (a, b) -> Core.Intrinsics.checked_urem_int(a, b),
    (a, b) -> Core.Intrinsics.flipsign_int(a, b),
]
const INT_OPERAND = Union{Bool, Int64, OTHER_WIDTH}
function int_refused(k, a, b)
    a isa INT_OPERAND || return true
    16 <= k <= 17 && return false
    b isa INT_OPERAND || return true
    # The shifts take a count of any integer type; a `Bool` to shift is refused.
    18 <= k <= 20 && return a isa Bool
    typeof(a) === typeof(b) || return false
    a isa Bool && return (6 <= k <= 9) || k == 12 || k == 14 || 18 <= k <= 30
    6 <= k <= 9 || return false
    # `sdiv_int` and `srem_int` read any type's bits as signed.
    iszero(b) || ((k == 6 || k == 8) && signed(a) == typemin(signed(typeof(a))) && signed(b) == -1)
end
function iintr(k, t, a, u, b)
    x, y = value(t, a), value(u, b)
    int_refused(k, x, y) && return "Unsupported"
    try
        show_value(Base.inferencebarrier(INT_INTRINSICS[k + 1])(Base.inferencebarrier(x), Base.inferencebarrier(y)))
    catch e
        e isa ErrorException ? "ErrorException" : e isa DivideError ? "DivideError" : rethrow()
    end
end

# The conversions (#2733, layer 3), in the order of the driver's `conv_name`, each called from a closure, on a
# type of `conv_type`'s tags and a value of `conv_value`'s (`value`'s, and 19 a `Char` of the word's low 32
# bits). Verne refuses what `conv_refused` says, as eval's `int_intrinsics::convert` does: a target that
# isn't an integer type (or `Bool`) for the casts, `Float64` for `uitofp` and `sitofp`, or one of those or
# `Char` for `bitcast`; a value that isn't an integer or `Bool` (or for `bitcast` a `Float64` or `Char`); and
# where C's 8-bit `Bool` and compiled code's 1-bit one answer differently. Widths that don't fit are rc1's
# `ErrorException`.
const CONVERSIONS = [
    (t, x) -> Core.Intrinsics.trunc_int(t, x), (t, x) -> Core.Intrinsics.sext_int(t, x),
    (t, x) -> Core.Intrinsics.zext_int(t, x), (t, x) -> Core.Intrinsics.uitofp(t, x),
    (t, x) -> Core.Intrinsics.sitofp(t, x), (t, x) -> Core.Intrinsics.bitcast(t, x),
]
conv_type(tag) = tag == 0 ? Int64 : tag == 1 ? Bool : tag == 3 ? Float64 : 4 <= tag <= 10 ? WIDE[tag - 3] :
    tag == 11 ? Int128 : tag == 12 ? UInt128 : tag == 19 ? Char : String
conv_value(tag, w) = tag == 19 ? reinterpret(Char, UInt32(UInt64(w) % 2^32)) : value(tag, w)
function conv_refused(c, T, x)
    is_int(U) = U === Bool || U === Int64 || U <: OTHER_WIDTH
    c <= 2 && !is_int(T) && return true
    3 <= c <= 4 && T !== Float64 && return true
    c == 5 && !(is_int(T) || T === Float64 || T === Char) && return true
    x isa INT_OPERAND || (c == 5 && x isa Union{Float64, Char}) || return true
    c == 0 && return T === Bool && x isa Union{Int8, UInt8}
    c == 1 && return x isa Bool && T !== Bool
    c == 2 && return x isa Bool && (T === Int8 || T === UInt8)
    c == 4 && return x isa Bool
    false
end
function cintr(c, t, u, b)
    T, x = conv_type(t), conv_value(u, b)
    conv_refused(c, T, x) && return "Unsupported"
    try
        show_value(Base.inferencebarrier(CONVERSIONS[c + 1])(Base.inferencebarrier(T), Base.inferencebarrier(x)))
    catch e
        e isa ErrorException ? "ErrorException" : rethrow()
    end
end

# String builtins (#2120), called on `String`, `Char` and `Int64` values, in the order of the driver's
# `str_name`. Append only, so that two layers' additions merge.
const STR_NAMES = ["length", "ncodeunits", "codeunit", "getindex", "iterate", "thisind", "nextind", "lastindex",
    "firstindex", "*", "==", "isless", "<", "isequal", "string", "repr", "print", "println",
    "prevind", "isvalid", "cmp", "startswith", "endswith", "occursin", "^",
    "findfirst", "findnext", "getindex", "reverse", "Symbol", "lpad", "rpad", "escape_string", "unescape_string",
    "SubString", "String", "strip", "lstrip", "rstrip", "chop", "chomp", "findlast", "findprev"]

# A string call's argument, as the driver's `str_arg` reads it: the first hex digit is its kind, and the rest
# its payload: `1` an `Int64` (16 digits), `2` a `String` (hex pairs), `3` a `Char` (Julia's word, 8 digits),
# `4` a `UnitRange{Int64}` (its first and last, 16 digits each), `5` a `SubString{String}` (#2199: `i` and `j`,
# 16 digits each, then the parent's bytes; `SubString(s, i, j)`, or the empty view where that throws).
function str_arg(a)
    h = string(a, base = 16)
    t, p = h[1], h[2:end]
    t == '1' && return reinterpret(Int64, parse(UInt64, p, base = 16))
    t == '2' && return String(hex2bytes(isodd(length(p)) ? p[1:end-1] : p))
    t == '3' && return reinterpret(Char, parse(UInt32, p, base = 16))
    t == '4' && return reinterpret(Int64, parse(UInt64, p[1:16], base = 16)):reinterpret(Int64, parse(UInt64, p[17:32], base = 16))
    if t == '5'
        i = reinterpret(Int64, parse(UInt64, p[1:16], base = 16))
        j = reinterpret(Int64, parse(UInt64, p[17:32], base = 16))
        q = p[33:end]
        s = String(hex2bytes(isodd(length(q)) ? q[1:end-1] : q))
        return try SubString(s, i, j) catch; SubString(s, 1, 0) end
    end
    nothing
end

# Julia's exceptions that Verne's string builtins name, and an `ArgumentError` with its message in hex
# (#2341), as the `OverflowError` of a range's slice (#4068); any other is refused there (`Unsupported`), such as a
# `MethodError` whose closest candidates list Base's methods, which Verne doesn't model for strings.
const STR_ERRORS = (StringIndexError = :StringIndexError, BoundsError = :BoundsError,
    InvalidCharError = :InvalidCharError, InexactError = :InexactError, MethodError = :MethodError,
    DomainError = :DomainError, DivideError = :DivideError)

# What a search for a string gives, from Julia's own answer `r`. Julia compares bytes, so a match can take a part of a
# character (#2854, ADR 0001, case 0013). Only then is the answer worked out here, on arrays of characters.
const SEARCHES = (occursin, findfirst, findnext, findlast, findprev)
function whole_match(f, args, r)
    f in SEARCHES && length(args) > 1 && args[1] isa AbstractString && args[2] isa AbstractString || return r
    t, s = args[1], args[2]
    (r === nothing || r === false || isempty(t)) && return r
    r isa UnitRange && isvalid(s, first(r)) && s[r] == t && return r
    a, b, at = collect(s), collect(t), collect(eachindex(s))
    hits = [at[i]:at[i+length(b)-1] for i in 1:length(a)-length(b)+1 if a[i:i+length(b)-1] == b]
    f === occursin && return !isempty(hits)
    if f === findfirst || f === findnext
        from = f === findnext ? args[3] : 1
        i = findfirst(h -> first(h) >= from, hits)
    else
        upto = f === findprev ? args[3] : lastindex(s)
        i = findlast(h -> last(h) <= upto, hits)
    end
    i === nothing ? nothing : hits[i]
end

function str(k, n, a1, a2, a3)
    f = getfield(Base, Symbol(STR_NAMES[k + 1]))
    args = (str_arg(a1), str_arg(a2), str_arg(a3))[1:min(n, 3)]
    # `escape_string(s, esc)` and `unescape_string(s, keep)` look a character up in `esc` or `keep`, which a
    # long range answers by walking it; Verne takes neither argument yet, so they are refused unasked.
    (f === escape_string || f === unescape_string) && length(args) != 1 && return "Unsupported -"
    io = IOBuffer()
    threw = false
    result = try
        f === println ? println(io, args...) : f === print ? print(io, args...) : whole_match(f, args, f(args...))
    catch e
        threw = true
        name = nameof(typeof(e))
        e isa ArgumentError ? Symbol("ArgumentError:" * bytes2hex(codeunits(e.msg))) :
            e isa OverflowError && f === getindex ? Symbol("OverflowError:" * bytes2hex(codeunits(e.msg))) :
            haskey(STR_ERRORS, name) ? STR_ERRORS[name] : :Unsupported
    end
    printed = take!(io)
    shown = threw ? string(result) : show_value(result)
    shown * " " * (isempty(printed) ? "-" : bytes2hex(printed))
end

# `parse(T, s)` and `tryparse(T, s)` (#2612): `T` by its index in `PARSE_TYPES` (the driver's `parse_type`),
# `s` as `str_arg` reads it; an `ArgumentError` or an `OverflowError` with its message in hex.
const PARSE_TYPES = [Int64, Bool, UInt8, Int8, UInt16, Int16, UInt32, Int32, UInt64, Int128, UInt128, Float64]

function parse_line(t, k, a)
    T = PARSE_TYPES[min(k, 11) + 1]
    s = str_arg(a)
    result = try
        t == 0 ? parse(T, s) : tryparse(T, s)
    catch e
        e isa ArgumentError ? Symbol("ArgumentError:" * bytes2hex(codeunits(e.msg))) :
            e isa OverflowError ? Symbol("OverflowError:" * bytes2hex(codeunits(e.msg))) : nameof(typeof(e))
    end
    result isa Symbol ? string(result) : show_value(result)
end

const OPS = Dict(
    "intr" => intr,
    "iintr" => iintr,
    "cintr" => cintr,
    "parse" => parse_line,
    "call" => call,
    "seq" => seq,
    "str" => str,
    "floatlit" => floatlit,
    "run" => run,
    # Under a broken pipe (#3844).
    "piped" => piped,
)
