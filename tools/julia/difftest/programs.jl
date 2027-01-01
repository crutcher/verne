# What the drivers that run programs share, for oracle.jl's operation tables: a program's text from its
# hex, a value as the drivers write it, and a program run as `julia FILE` runs it.

show_value(x::Int64) = "i" * string(reinterpret(UInt64, x), base = 16)
show_value(x::Bool) = string(x)
show_value(::Nothing) = "nothing"
show_value(x::Float64) = "f" * string(reinterpret(UInt64, x), base = 16)
show_value(x::Tuple) = "t" * bytes2hex(codeunits(sprint(print, x)))
show_value(x::UnitRange{Int64}) = "r" * bytes2hex(codeunits(sprint(print, x)))
# A type (#655): `T` and how Julia shows it.
# A symbol (#740): `Y` and its name.
show_value(x::Symbol) = "Y" * bytes2hex(codeunits(string(x)))
show_value(x::Type) = "T" * bytes2hex(codeunits(sprint(show, x)))
# A string (#744): `s` and its bytes; a character, `c` and its bytes.
show_value(x::String) = "s" * bytes2hex(codeunits(x))
show_value(x::Char) = "c" * bytes2hex(codeunits(string(x)))
# A `SubString{String}` (#2199): `u`, its offset and count of code units, each in hex and a `.`, then its
# parent's bytes.
show_value(x::SubString{String}) = "u" * string(x.offset, base = 16) * "." * string(x.ncodeunits, base = 16) * "." *
    bytes2hex(codeunits(x.string))
# An integer of another width (#1645): `x` and its type and printed value, as `UInt8(255)`.
show_value(x::Union{Int8, UInt8, Int16, UInt16, Int32, UInt32, UInt64, Int128, UInt128}) =
    "x" * bytes2hex(codeunits(string(typeof(x), "(", x, ")")))
# A `BigInt` (#1450): as an integer of another width is, `x` and its type and printed value.
show_value(x::BigInt) = "x" * bytes2hex(codeunits(string("BigInt(", x, ")")))
# A `BigFloat` (#1450, layer 5b): the same, `BigFloat(1.5)`.
show_value(x::BigFloat) = "x" * bytes2hex(codeunits(string("BigFloat(", x, ")")))
show_value(x) = "Unsupported"


# Whether a call is `^` of two numbers, one a float: a value in Julia that Verne doesn't support yet (#793).
unsupported_power(f, args) = f === (^) && length(args) == 2 && all(a -> a isa Number, args) && any(a -> a isa AbstractFloat, args)

# Whether a `MethodError` is one of `Float64`, `Int64` or `Bool` that Verne refuses (#1649, #1682): eval's
# `Candidates` lists every call of values of the kinds its tables know, but an instance of the program's
# own types (which may be under `Number`), whose kind they don't, and a character alone, whose list names
# a standard library's file; the program's module is `m`.
instance_of(a, m) = parentmodule(typeof(a)) === m && !(a isa Function) && !(a isa Type)
refused_conversion(e, m) = e isa MethodError && any(t -> e.f === t, (Float64, Int64, Bool)) &&
    (any(a -> instance_of(a, m), e.args) || (length(e.args) == 1 && e.args[1] isa AbstractChar))

# A program run in a fresh module, its `print` and `println` writing to a buffer: its outcome, then
# what it printed. The buffer's `:module` is the program's, so that its names print as in Main, as
# `julia FILE` prints them (`S`, not `Main.anonymous.S`, #740). An exception's name stands for it, an
# `ArgumentError`'s with its message (#2341); Julia's own errors that M4 reports as unsupported (a value of
# another type) are `Unsupported`.
run(t; mapexpr = identity) = run_as(t, () -> true; mapexpr)

# The same through a broken pipe (#3844): write `k`, from 0, fails where bit `k` of `mask` is set, with the
# exception that a pipe whose reader has closed gives. One `print` or `println` is one write here, as it is one
# event of Verne's, and none if it has nothing to write; what was asked is recorded whole, failed or not.
function piped(mask, t)
    k = 0
    run_as(t, () -> (k += 1; k > 64 || !isodd(mask >> (k - 1))))
end

# A program run whose writes each ask `works()` if they work.
function run_as(t, works; mapexpr = identity)
    m = Module()
    # A new module reads 1.13's grammar; `julia FILE`'s `Main` reads its own version's (#962: `break _ v`).
    isdefined(Base, :set_syntax_version) && Base.set_syntax_version(m, VersionNumber(VERSION.major, VERSION.minor))
    io = IOBuffer()
    out = IOContext(io, :module => m)
    function told(f, xs)
        n = position(io)
        f(out, xs...)
        position(io) == n || works() || throw(Base.IOError("write: broken pipe (EPIPE)", Base.UV_EPIPE))
        nothing
    end
    Core.eval(m, :(println(xs...) = $told(Base.println, xs)))
    Core.eval(m, :(print(xs...) = $told(Base.print, xs)))
    # `^` as Verne has it: one with a float isn't supported yet (#793), which an ArgumentError stands for.
    # A literal exponent calls this too (`Base.literal_pow` of a function that isn't Base's `^`), with
    # Base's value when it isn't negative; the generators write no negative one (#940).
    Core.eval(m, :(^(xs...) = $unsupported_power(Base.:^, xs) ? throw(ArgumentError("a float power")) : Base.:^(xs...)))
    # Whether the run threw: its result is then the exception's name, a `Symbol`, and a program's own
    # symbol value (#740) is not one.
    threw = false
    result = try
        include_string(mapexpr, m, text_of(t))
    catch e
        threw = true
        e = e isa LoadError ? e.error : e
        refused_conversion(e, m) ? :Unsupported :
        e isa Base.Meta.ParseError || (e isa ErrorException && startswith(e.msg, "syntax:")) ? :error :
        e isa DivideError ? :DivideError : e isa MethodError ? :MethodError :
        e isa UndefVarError ? :UndefVarError : e isa TypeError ? :TypeError :
        e isa StackOverflowError ? :StackOverflowError : e isa InexactError ? :InexactError :
        e isa BoundsError ? :BoundsError : e isa FieldError ? :FieldError : e isa DomainError ? :DomainError :
        e isa StringIndexError ? :StringIndexError : e isa Base.InvalidCharError ? :InvalidCharError :
        e isa Base.CodePointError ? :CodePointError :
        # The float power's stand-in is `Unsupported`; any other `ArgumentError` its message in hex (#2341).
        e isa ArgumentError ? (e.msg == "a float power" ? :Unsupported : Symbol("ArgumentError:" * bytes2hex(codeunits(e.msg)))) :
        e isa Base.IOError ? :IOError : e isa ErrorException ? :ErrorException : rethrow()
    end
    printed = take!(io)
    shown = threw ? string(result) : show_value(result)
    shown * " " * (isempty(printed) ? "-" : bytes2hex(printed))
end
