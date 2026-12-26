# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0568 is one program asking for isdirpath.
# which on the original calls selected path.jl:255.

# base/path.jl:30
    splitdrive(path::String) = ("",path)

# base/path.jl:27-28
    @inline isseparator(c::Char) = c === '/'
    @inline isseparator(c::UInt8) = c === UInt8('/')

# base/some.jl:67
isnothing(x) = x === nothing

# base/some.jl:100
something(x::Nothing, y...) = something(y...)

# base/some.jl:102
something(x::Any, y...) = x

# base/strings/basic.jl:579-582
struct EachStringIndex{T<:AbstractString}
    s::T
end
keys(s::AbstractString) = EachStringIndex(s)

# base/array.jl:2747-2748
findlast(testf::Function, A::Union{AbstractArray, AbstractString}) =
    findprev(testf, A, last(keys(A)))

# base/strings/search.jl:671-682
function findprev(testf::Function, s::AbstractString, i::Integer)
    i = Int(i)
    z = ncodeunits(s) + 1
    0 ≤ i ≤ z || throw(BoundsError(s, i))
    i == z && return nothing
    @inbounds i == 0 || isvalid(s, i) || string_index_err(s, i)
    while i >= 1
        testf(@inbounds s[i]) && return i
        i = @inbounds prevind(s, i)
    end
    return nothing
end

# base/strings/basic.jl:586
last(e::EachStringIndex) = lastindex(e.s)

# base/path.jl:273-276
function splitdir(path::String)
    a, b = splitdrive(path)
    _splitdir_nodrive(a,b)
end

# base/path.jl:280-289
function _splitdir_nodrive(drive::String, path::String)::Tuple{String, String}
    lastsepind = findlast(isseparator, path)

    isnothing(lastsepind) && return drive, path

    dir = path[1:something(findprev(!isseparator, path, lastsepind), 1)]
    tail = path[nextind(path, lastsepind):end]

    return drive * dir, tail
end

# base/essentials.jl:523
argtail(_, rest...) = rest

# base/essentials.jl:541
tail(x::Tuple) = argtail(x...)

# base/operators.jl:1444
in(x, itr::Tuple) = _in_tuple(x, itr)

# base/operators.jl:1448-1456
function _in_tuple(x, @nospecialize(itr::Tuple), result = false)
    @inline
    isempty(itr) && return result
    v = (itr[1] == x)
    if v === true
        return true
    end
    return _in_tuple(x, tail(itr), result | v)
end

# base/tuple.jl:670-671
isempty(x::Tuple{}) = true
isempty(@nospecialize x::Tuple) = false

# base/operators.jl:1103-1108
struct ComposedFunction{O,I} <: Function
    outer::O
    inner::I
    ComposedFunction{O, I}(outer, inner) where {O, I} = new{O, I}(outer, inner)
    ComposedFunction(outer, inner) = new{Core.Typeof(outer),Core.Typeof(inner)}(outer, inner)
end

# base/operators.jl:1122
∘(f, g) = ComposedFunction(f, g)

# base/operators.jl:1167
# In Main, ! → Base.:!.
Base.:!(f::Function) = (!) ∘ f

# base/operators.jl:1110-1114
(c::ComposedFunction)(x...; kw...) = call_composed(unwrap_composed(c), x, kw)
unwrap_composed(c::ComposedFunction) = (unwrap_composed(c.outer)..., unwrap_composed(c.inner)...)
unwrap_composed(c) = (maybeconstructor(c),)
call_composed(fs, x, kw) = (@inline; fs[1](call_composed(tail(fs), x, kw)))
call_composed(fs::Tuple{Any}, x, kw) = fs[1](x...; kw...)

# base/operators.jl:1119
maybeconstructor(f) = f

# base/path.jl:255-260
function isdirpath(path::String)::Bool
    # Reimplements occursin(r"(?:^|/)\.{0,2}$"sa, splitdrive(path)[2])

    _, after_last_separator = _splitdir_nodrive("", splitdrive(path)[2])
    return after_last_separator in ("", ".", "..")
end

# Calls
println(isdirpath(""))
println(isdirpath("/"))
println(isdirpath("."))
println(isdirpath("a/b/"))
println(isdirpath("/tmp/a.b.c"))
println(isdirpath("../π"))
println(isdirpath(".hidden"))
