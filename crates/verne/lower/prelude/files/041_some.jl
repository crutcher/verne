# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/some.jl:17-17
nonnothingtype(@nospecialize(T::Type)) = typesplit(T, Nothing)

#@ base/some.jl:18-18
promote_rule(T::Type{Nothing}, S::Type) = Union{S, Nothing}

#@ base/some.jl:19-25
function promote_rule(T::Type{>:Nothing}, S::Type)
    R = nonnothingtype(T)
    R >: T && return Any
    T = R
    R = promote_type(T, S)
    return Union{R, Nothing}
end

#@ base/some.jl:27-32
function nonnothingtype_checked(T::Type)
    R = nonnothingtype(T)
    R >: T && error("could not compute non-nothing type")
    R <: Union{} && error("cannot convert a value to nothing for assignment")
    return R
end

#@ base/some.jl:34-34
convert(::Type{T}, x::T) where {T>:Nothing} = x

#@ base/some.jl:35-35
convert(::Type{T}, x) where {T>:Nothing} = convert(nonnothingtype_checked(T), x)

#@ base/some.jl:54-54
notnothing(x::Any) = x

#@ base/some.jl:55-55
notnothing(::Nothing) = throw(ArgumentError("nothing passed to notnothing"))

#@ base/some.jl:97-97
function something end

#@ base/some.jl:99-99
something() = throw(ArgumentError("No value arguments present"))

#@ base/some.jl:100-100
something(x::Nothing, y...) = something(y...)

#@ base/some.jl:102-102
something(x::Any, y...) = x

#@ base/some.jl:171-171
const hash_some_seed = UInt == UInt64 ? 0xde5c997007a4ca3a : 0x78c29c09
