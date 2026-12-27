# `BigFloat`'s operations, for tools/julia/difftest/oracle.jl. Operands are `BigInt`s: an integer, a
# precision, and a mode (0 Nearest, 1 ToZero, 2 FromZero, 3 Up, 4 Down).
const MODES = [RoundNearest, RoundToZero, RoundFromZero, RoundUp, RoundDown]

# A BigFloat as the driver writes it: `nan`, `inf`, `-inf`, `0`, `-0`, or `[-]M:E` for ± 0.M × 2^E.
function show_float(x::BigFloat)
    isnan(x) && return :nan
    isinf(x) && return Symbol(x > 0 ? "inf" : "-inf")
    iszero(x) && return Symbol(signbit(x) ? "-0" : "0")
    p = precision(x)
    e = exponent(x) + 1
    m = setprecision(BigFloat, p + 64) do
        BigInt(ldexp(abs(x), p - e))
    end
    Symbol((signbit(x) ? "-" : "") * string(m, base = 16) * ":" * string(e))
end

# `f` of the operands under precision `p` and mode `m`, as Julia's operators round.
under(f, p, m) = setprecision(() -> setrounding(f, BigFloat, MODES[Int(m) + 1]), BigFloat, Int(p))

# `a × 2^k` at precision `p`: `a` to nearest, then scaled (exactly, unless it leaves MPFR's range).
scaled(a, p, k) = under(() -> ldexp(BigFloat(a; precision = Int(p)), Int(k)), p, 0)

# `op` of two scaled operands, `a × 2^ka` and `b × 2^kb`.
two(op) = (a, pa, ka, b, pb, kb, p, m) -> (pa < 1 || pb < 1 || p < 1) ? :error : begin
    x = scaled(a, pa, ka)
    y = scaled(b, pb, kb)
    show_float(under(() -> op(x, y), p, m))
end

compare4(x, y) = Symbol(join([Int(x == y), Int(x < y), Int(x <= y), cmp(x, y)], "_"))

function toint(x, m)
    isfinite(x) || return :none
    !iszero(x) && exponent(x) + 1 - precision(x) > 2^32 && return :toolarge
    round(BigInt, x, MODES[Int(m) + 1])
end

# sin, cos or tan of x = a·2^k at pa bits, rounded to p bits by mode m: `none` where the crate gives none.
function trig_case(f, a, pa, k, p, m)
    (pa < 1 || p < 1) && return :error
    x = scaled(a, pa, k)
    if isfinite(x) && !iszero(x)
        e = exponent(x) + 1
        (e > (1 << 12) || e < -(1 << 14)) && return :none
    end
    show_float(under(() -> f(x), p, m))
end

# Julia's integer types by signedness and width, and `Bool` for a width of 1 (`intparse`, #2002).
const INT_TYPES = Dict((true, 8) => Int8, (true, 16) => Int16, (true, 32) => Int32, (true, 64) => Int64,
    (true, 128) => Int128, (false, 8) => UInt8, (false, 16) => UInt16, (false, 32) => UInt32,
    (false, 64) => UInt64, (false, 128) => UInt128)

# `parse(T, text; base)` as the driver writes it: the value in signed hex, `true` or `false`, or the
# error's kind from its message; a digit's as `digit_B_C`, the base and the first byte of the character
# shown.
function int_parse(t, sg, bits, base)
    (bits in (1, 8, 16, 32, 64, 128) && base <= 62 && base != 1) || return :error
    T = bits == 1 ? Bool : INT_TYPES[(sg != 0, Int(bits))]
    s = text_of(t)
    try
        v = base == 0 ? parse(T, s) : parse(T, s; base = Int(base))
        return T === Bool ? Symbol(v ? "true" : "false") : Symbol(string(v, base = 16))
    catch e
        e isa OverflowError && return :overflow
        e isa ArgumentError || rethrow()
        m = e.msg
        startswith(m, "input string is empty or only contains whitespace") && return :empty
        startswith(m, "premature end of integer") && return :premature
        startswith(m, "extra characters after whitespace") && return :extra
        startswith(m, "input string is empty") && return :boolempty
        startswith(m, "input string only contains whitespace") && return :boolblank
        startswith(m, "invalid Bool representation") && return :notbool
        r = match(r"^invalid base (\d+) digit ('(?:[^'\\]|\\.)+') in "s, m)
        r === nothing && rethrow()
        c = Meta.parse(r[2])::Char
        return Symbol("digit_", r[1], "_", codeunit(string(c), 1))
    end
end

# `tryparse(Float64, text)` as the driver writes it (#2002): the pattern in hex, or for `nothing` the
# `Base.Parsers` failure `parsefloat` gives the text without its ASCII spaces, as rc1's `tryparse` reads it.
function f64_parse(t, _, _)
    s = text_of(t)
    r = tryparse(Float64, s)
    r === nothing || return Symbol(string(reinterpret(UInt64, r), base = 16))
    i, j = 1, ncodeunits(s)
    while i <= j && Base.isspace_ascii(codeunit(s, i)); i += 1; end
    while j >= i && Base.isspace_ascii(codeunit(s, j)); j -= 1; end
    k = Base.Parsers.parsefloat(Float64, codeunits(s), i, j)
    k === Base.Parsers.OVERFLOW && return :overflow
    k === Base.Parsers.UNDERFLOW && return :underflow
    return :invalid
end

# `string(n; base, pad)` as the driver writes it (#2002): `s_` then the text, or the error's kind
# (`needsneg`, `badbase`, `inexact`); `n` an `Int128`, or a `UInt128` past it. Past numtext's pad limit
# of 2^30 it is `toolong` once the base passes, where Julia would allocate the string.
function int_text(n, base, pad)
    (typemin(Int) <= base <= typemax(Int) && typemin(Int) <= pad <= typemax(Int)) || return :error
    typemin(Int128) <= n <= typemax(UInt128) || return :error
    x = n <= typemax(Int128) ? Int128(n) : UInt128(n)
    try
        pad > 2^30 && (string(x; base = Int(base)); return :toolong)
        return Symbol("s_", string(x; base = Int(base), pad = Int(pad)))
    catch e
        e isa InexactError && return :inexact
        e isa DomainError || rethrow()
        m = sprint(showerror, e)
        occursin("For negative", m) && return :needsneg
        occursin("base must satisfy", m) && return :badbase
        rethrow()
    end
end

OPS = Dict(
    "add" => two(+),
    "sub" => two(-),
    "div" => two(/),
    "tof64" => (a, pa, k, m) -> pa < 1 ? :error : begin
        y = Float64(scaled(a, pa, k), MODES[Int(m) + 1])
        isnan(y) ? :nan : Symbol(string(reinterpret(UInt64, y), base = 16))
    end,
    # The text is the number's bytes, the most significant first. `nothing` is `invalid`, a 0 byte
    # included (Julia 1.14; 1.13 threw).
    "parse" => (t, p, m) -> p < 1 ? :error : begin
        text = text_of(t)
        r = tryparse(BigFloat, text; precision = Int(p), rounding = convert(Base.MPFR.MPFRRoundingMode, MODES[Int(m) + 1]))
        r === nothing ? :invalid : show_float(r)
    end,
    # `parse(T, text; base)` for an integer type, or `Bool` for a width of 1 (#2002).
    "intparse" => int_parse,
    # `parse(Float64, text)` (#2002).
    "f64parse" => f64_parse,
    # `string(n; base, pad)` (#2002).
    "inttext" => int_text,
    # m significant digits of a × 2^k (to nearest), and the decimal exponent: MPFR's %.(m-1)Re.
    "sci" => (a, pa, k, m) -> (pa < 1 || m < 1) ? :error : begin
        x = scaled(a, pa, k)
        (isfinite(x) && !iszero(x)) || return :special
        # Past a binary exponent or a scale of 2^17 the crate says toolarge (#253).
        abs(exponent(x) + 1 - precision(x)) > 131072 && return :toolarge
        # Not abs(x): it rounds to the default precision.
        s = lstrip(Base.MPFR.string_mpfr(x, "%.$(Int(m) - 1)Re"), '-')
        mant, ex = split(s, 'e')
        abs(Int(m) - 1 - parse(Int, ex)) > 131072 && return :toolarge
        Symbol(replace(mant, "." => "") * ":" * string(parse(Int, ex)))
    end,
    # Julia's string(x); toolarge past the crate's precision limit of 2^20 (2^16 until #1572). Past a
    # binary exponent of 2^17, and past twice a precision past 2^16, the crate's digits come from Ziv's
    # strategy (#253), `unsupported` where its rounds don't decide, which Julia never says.
    "str" => (a, pa, k) -> pa < 1 ? :error : begin
        x = scaled(a, pa, k)
        isfinite(x) && !iszero(x) && precision(x) > 1048576 && return :toolarge
        Symbol(string(x))
    end,
    # ==, <, <= and cmp, as one answer: `eq lt le cmp`.
    "cmp" => (a, pa, ka, b, pb, kb) -> (pa < 1 || pb < 1) ? :error : compare4(scaled(a, pa, ka), scaled(b, pb, kb)),
    "cmpf" => (w, pa, v, pb) -> (pa < 1 || pb < 1) ? :error :
        compare4(BigFloat(reinterpret(Float64, UInt64(w)); precision = Int(pa)), BigFloat(reinterpret(Float64, UInt64(v)); precision = Int(pb))),
    # round(BigInt, x, mode), as `none` where Julia throws InexactError; toolarge past a binary exponent
    # of 2^32, which no case here reaches.
    "toint" => (a, pa, k, m) -> pa < 1 ? :error : toint(scaled(a, pa, k), m),
    "tointf" => (w, pa, m) -> pa < 1 ? :error : toint(BigFloat(reinterpret(Float64, UInt64(w)); precision = Int(pa)), m),
    # The same at any exponent: Ziv's strategy in the crate (#253).
    "decz" => (a, e, p, m) -> p < 1 ? :error :
        show_float(parse(BigFloat, string(a) * "e" * string(e); precision = Int(p), rounding = convert(Base.MPFR.MPFRRoundingMode, MODES[Int(m) + 1]))),
    "dec" => (a, e, p, m) -> p < 1 ? :error :
        show_float(parse(BigFloat, string(a) * "e" * string(e); precision = Int(p), rounding = convert(Base.MPFR.MPFRRoundingMode, MODES[Int(m) + 1]))),
    "fromf64" => (w, p, m) -> p < 1 ? :error : show_float(BigFloat(reinterpret(Float64, UInt64(w)), MODES[Int(m) + 1]; precision = Int(p))),
    "fma" => (a, pa, ka, b, pb, kb, c, pc, kc, p, m) -> (pa < 1 || pb < 1 || pc < 1 || p < 1) ? :error : begin
        x, y, z = scaled(a, pa, ka), scaled(b, pb, kb), scaled(c, pc, kc)
        show_float(under(() -> fma(x, y, z), p, m))
    end,
    # The crate's exp gives `none` only for an x below 2^-(2^12) by its scale (exponent less precision)
    # that isn't below 2^-(p+2), where its answer would need a long series (#2175).
    "exp" => (a, pa, k, p, m) -> (pa < 1 || p < 1) ? :error : begin
        x = scaled(a, pa, k)
        if isfinite(x) && !iszero(x)
            e = exponent(x) + 1
            (e + p + 2 > 0 && e - precision(x) < -(1 << 12)) && return :none
        end
        show_float(under(() -> exp(x), p, m))
    end,
    # log (#1449): Julia's log throws a DomainError below zero, where MPFR (and the crate) give NaN.
    "log" => (a, pa, k, p, m) -> (pa < 1 || p < 1) ? :error : begin
        x = scaled(a, pa, k)
        try
            show_float(under(() -> log(x), p, m))
        catch e
            e isa DomainError ? :domain : rethrow()
        end
    end,
    # log2 p mode fuel: the crate's fuel is always enough here.
    "log2" => (p, m, fuel) -> p < 1 ? :error : show_float(under(() -> log(BigFloat(2)), p, m)),
    # sin, cos and tan (#1449): the crate gives `none` for an x of MPFR exponent above 2^12 or below -2^14, for now.
    "sin" => (a, pa, k, p, m) -> trig_case(sin, a, pa, k, p, m),
    "cos" => (a, pa, k, p, m) -> trig_case(cos, a, pa, k, p, m),
    "tan" => (a, pa, k, p, m) -> trig_case(tan, a, pa, k, p, m),
    # atan (#1449): the crate gives `none` for an x of MPFR exponent past ±2^14, for now.
    "atan" => (a, pa, k, p, m) -> (pa < 1 || p < 1) ? :error : begin
        x = scaled(a, pa, k)
        (isfinite(x) && !iszero(x) && abs(exponent(x) + 1) > (1 << 14)) && return :none
        show_float(under(() -> atan(x), p, m))
    end,
    # pi p mode fuel (#1449): the crate's fuel is always enough here.
    "pi" => (p, m, fuel) -> p < 1 ? :error : show_float(under(() -> BigFloat(π), p, m)),
    # Julia's sqrt throws a DomainError below zero, where MPFR (and the crate) give NaN.
    "sqrt" => (a, pa, k, p, m) -> (pa < 1 || p < 1) ? :error : begin
        x = scaled(a, pa, k)
        try
            show_float(under(() -> sqrt(x), p, m))
        catch e
            e isa DomainError ? :domain : rethrow()
        end
    end,
    "ldexp" => (a, pa, k, p, m) -> (pa < 1 || p < 1) ? :error : begin
        x = BigFloat(a; precision = Int(pa))
        show_float(under(() -> ldexp(x, Int(k)), p, m))
    end,
    "mul" => (a, pa, b, pb, p, m) -> (pa < 1 || pb < 1 || p < 1) ? :error : begin
        x = BigFloat(a; precision = Int(pa))
        y = BigFloat(b; precision = Int(pb))
        show_float(under(() -> x * y, p, m))
    end,
    "frombig" => (a, p, m) -> p < 1 ? :error : show_float(BigFloat(a, MODES[Int(m) + 1]; precision = Int(p))),
)
