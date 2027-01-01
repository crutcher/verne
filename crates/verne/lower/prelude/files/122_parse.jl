# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/parse.jl:53-53
isspace_ascii(b::UInt8) = (b == UInt8(' ')) | (UInt8('\t') <= b <= UInt8('\r'))

#@ base/parse.jl:173-182
function tryparse_internal(::Type{T}, s::AbstractString, startpos::Int, endpos::Int, base::Integer, raise::Bool) where T<:Integer
    if s isa UTF8String
        # the last byte of the span, which is empty if `startpos` is not positive
        j = 1 <= startpos <= endpos ? nextind(s, endpos) - 1 : startpos - 1
        return parseint_utf8(T, s, startpos, j, Int(base), raise)
    end
    # other string types are parsed from a UTF-8 copy
    str = 1 <= startpos <= endpos ? String(SubString(s, startpos, endpos)) : ""
    return parseint_utf8(T, str, 1, ncodeunits(str), Int(base), raise)
end

#@ base/parse.jl:185-192
@inline function skipword(s::AbstractString, i::Int, j::Int, word::Tuple{Vararg{Char}})
    for w in word
        i <= j || return 0
        c, i = iterate(s, i)::Tuple{AbstractChar, Int}
        c == w || return 0
    end
    return i
end

#@ base/parse.jl:195-201
@inline function allspace(s::AbstractString, i::Int, j::Int)
    while i <= j
        c, i = iterate(s, i)::Tuple{AbstractChar, Int}
        isspace(c) || return false
    end
    return true
end

#@ base/parse.jl:208-236
function tryparse_internal(::Type{Bool}, sbuff::AbstractString,
        startpos::Int, endpos::Int, base::Integer, raise::Bool)
    if startpos > endpos
        raise && throw(ArgumentError("input string is empty"))
        return nothing
    end
    c, i = iterate(sbuff, startpos)::Tuple{AbstractChar, Int}
    if isdigit(c)
        i > endpos && c <= '1' && return c == '1'   # a lone `0` or `1`
        intres = tryparse_internal(UInt8, sbuff, startpos, endpos, base, false)
        (intres == 1) && return true
        (intres == 0) && return false
    else
        # `true` or `false`, with whitespace around it
        while isspace(c) && i <= endpos
            c, i = iterate(sbuff, i)::Tuple{AbstractChar, Int}
        end
        i = c == 't' ? skipword(sbuff, i, endpos, ('r', 'u', 'e')) :
            c == 'f' ? skipword(sbuff, i, endpos, ('a', 'l', 's', 'e')) : 0
        i > 0 && allspace(sbuff, i, endpos) && return c == 't'
    end
    if raise
        allspace(sbuff, startpos, endpos) &&
            throw(ArgumentError("input string only contains whitespace"))
        throw(ArgumentError(
            "invalid Bool representation: $(repr(SubString(sbuff, startpos, endpos)))"))
    end
    return nothing
end

#@ base/parse.jl:238-243
@inline function check_valid_base(base)
    if 2 <= base <= 62
        return base
    end
    throw(ArgumentError("invalid base: base must be 2 ≤ base ≤ 62, got $base"))
end

#@ base/parse.jl:262-266
@inline function parseint_string(::Type{T}, s::AbstractString, base, raise::Bool) where {T<:Integer}
    b = base === nothing ? 0 : Int(check_valid_base(base))  # 0 takes the base from a prefix
    T <: BitInteger && s isa UTF8String && return parseint_utf8(T, s, 1, ncodeunits(s), b, raise)
    return tryparse_internal(T, s, firstindex(s), lastindex(s), b, raise)
end

#@ base/parse.jl:284-284
tryparse(::Type{T}, s::AbstractString) where {T<:IEEEFloat} = tryparse(T, String(s)::String)

#@ base/parse.jl:346-347
tryparse_internal(T::Type{Complex{S}}, s::AbstractString, i::Int, e::Int, raise::Bool) where S<:Real =
    tryparse_internal(T, String(s), i, e, raise)

#@ base/parse.jl:350-351
tryparse_internal(::Type{T}, s::AbstractString, startpos::Int, endpos::Int) where T<:Real =
    startpos == firstindex(s) && endpos == lastindex(s) ? tryparse(T, s) : tryparse(T, SubString(s, startpos, endpos))

#@ base/parse.jl:352-358
function tryparse_internal(::Type{T}, s::AbstractString, startpos::Int, endpos::Int, raise::Bool) where T<:Real
    result = tryparse_internal(T, s, startpos, endpos)
    if raise && result === nothing
        _parse_failure(T, s, startpos, endpos)
    end
    return result
end

#@ base/parse.jl:359-365
function tryparse_internal(::Type{T}, s::AbstractString, raise::Bool; kwargs...) where T<:Real
    result = tryparse(T, s; kwargs...)
    if raise && result === nothing
        _parse_failure(T, s)
    end
    return result
end

#@ base/parse.jl:366-367
@noinline _parse_failure(T, s::AbstractString, startpos = firstindex(s), endpos = lastindex(s)) =
    throw(ArgumentError(LazyString("cannot parse ", repr(s[startpos:endpos]), " as ", T)))

#@ base/parse.jl:369-370
tryparse_internal(::Type{T}, s::AbstractString, startpos::Int, endpos::Int, raise::Bool) where T<:Integer =
    tryparse_internal(T, s, startpos, endpos, 10, raise)

#@ base/parse.jl:374-375
parse(::Type{T}, s::AbstractString) where T<:Complex =
    convert(T, tryparse_internal(T, s, firstindex(s), lastindex(s), true))

#@ base/parse.jl:377-378
tryparse(T::Type{Complex{S}}, s::AbstractString) where S<:Real =
    tryparse_internal(T, s, firstindex(s), lastindex(s), false)
