# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/essentials.jl:7-7
const Bottom = Union{}

#@ base/essentials.jl:523-523
argtail(_, rest...) = rest

#@ base/essentials.jl:541-542
tail(x::Tuple) = argtail(x...)
tail(::Tuple{}) = throw(ArgumentError("Cannot call tail on an empty tuple."))

#@ base/essentials.jl:737-740
function cconvert end

cconvert(::Type{T}, x) where {T} = x isa T ? x : convert(T, x) # do the conversion eagerly in most cases
cconvert(::Type{Union{}}, x...) = convert(Union{}, x...)

#@ base/essentials.jl:742-742
unsafe_convert(::Type{T}, x::T) where {T} = x # unsafe_convert (like convert) defaults to assuming the convert occurred

#@ base/essentials.jl:1531-1531
struct Missing end

#@ base/essentials.jl:1540-1540
const missing = Missing()

#@ base/essentials.jl:1549-1549
ismissing(x) = x === missing

# ---- arrays (#2061)

#@ base/essentials.jl:12-12
size(a::Array) = getfield(a, :size)

#@ base/essentials.jl:14-15
size(a::GenericMemory) = (getfield(a, :length),)
throw_boundserror(A) = (@noinline; throw(BoundsError(A, ())))

#@ base/essentials.jl:16-16
throw_boundserror(A, I) = (@noinline; throw(BoundsError(A, I)))

#@ base/essentials.jl:18-19
_throw_boundserror_indices(A) = (@noinline; throw(BoundsError(A, ())))
_throw_boundserror_indices(A, i1, I::Vararg{Any,N}) where {N} = (@noinline; throw(BoundsError(A, (i1, I...))))

#@ base/essentials.jl:385-388
function checkbounds(::Type{Bool}, A::Union{Array, Memory}, i::Int)
    @inline
    ult_int(bitcast(UInt, sub_int(i, 1)), bitcast(UInt, length(A)))
end

#@ base/essentials.jl:389-393
function checkbounds(A::AbstractArray, I...)
    @inline
    checkbounds(Bool, A, I...) || _throw_boundserror_indices(A, I...)
    nothing
end

#@ base/essentials.jl:395-395
default_access_order(::GenericMemory{:not_atomic}) = :not_atomic

#@ base/essentials.jl:400-404
function getindex(A::GenericMemory, i::Int)
    @_noub_if_noinbounds_meta
    (@_boundscheck) && checkbounds(A, i)
    memoryrefget(memoryrefnew(A, i, false), default_access_order(A), false)
end

#@ base/essentials.jl:1073-1077
function getindex(A::Array, i::Int)
    @_noub_if_noinbounds_meta
    @boundscheck checkbounds(A, i)
    memoryrefget(memoryrefnew(getfield(A, :ref), i, false), :not_atomic, false)
end

#@ base/essentials.jl:1296-1296
length(a::Array{T,1}) where {T} = getfield(getfield(a, :size), 1)
