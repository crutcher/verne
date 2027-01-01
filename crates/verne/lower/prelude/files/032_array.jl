# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/array.jl:11-13
struct DimensionMismatch <: Exception
    msg::AbstractString
end

#@ base/array.jl:14-14
DimensionMismatch() = DimensionMismatch("")

#@ base/array.jl:23-23
const AbstractVector{T} = AbstractArray{T,1}

#@ base/array.jl:31-31
const AbstractMatrix{T} = AbstractArray{T,2}

#@ base/array.jl:38-38
const AbstractVecOrMat{T} = Union{AbstractVector{T}, AbstractMatrix{T}}

#@ base/array.jl:40-40
const DimOrInd = Union{Integer, AbstractUnitRange}

#@ base/array.jl:41-41
const IntOrInd = Union{Int, AbstractUnitRange}

#@ base/array.jl:60-60
const Vector{T} = Array{T,1}

#@ base/array.jl:71-71
const Matrix{T} = Array{T,2}

#@ base/array.jl:90-90
const VecOrMat{T} = Union{Vector{T}, Matrix{T}}

#@ base/array.jl:105-105
const DenseVector{T} = DenseArray{T,1}

#@ base/array.jl:112-112
const DenseMatrix{T} = DenseArray{T,2}

#@ base/array.jl:119-119
const DenseVecOrMat{T} = Union{DenseVector{T}, DenseMatrix{T}}

#@ base/array.jl:135-156
function _safeindex(ex)
    isa(ex, Expr) || return ex
    if ex.head === :(=)
        lhs = ex.args[1]
        if isa(lhs, Expr) && lhs.head === :ref # xs[i] = x
            rhs = ex.args[2]
            xs = lhs.args[1]
            args = Vector{Any}(undef, length(lhs.args)-1)
            for i = 2:length(lhs.args)
                args[i-1] = _safeindex(lhs.args[i])
            end
            return Expr(:call, GlobalRef(@__MODULE__, :__safe_setindex!), xs, _safeindex(rhs), args...)
        end
    elseif ex.head === :ref # xs[i]
        return Expr(:call, GlobalRef(@__MODULE__, :__safe_getindex), ex.args...)
    end
    args = Vector{Any}(undef, length(ex.args))
    for i = 1:length(ex.args)
        args[i] = _safeindex(ex.args[i])
    end
    return Expr(ex.head, args...)
end

#@ base/array.jl:188-188
asize_from(a::Array, n) = n > ndims(a) ? () : (size(a,n), asize_from(a, n+1)...)

#@ base/array.jl:190-190 signature
allocatedinline(@nospecialize T::Type) = Core._unheld_body()

#@ base/array.jl:206-206
isbitsunion(u::Type) = u isa Union && allocatedinline(u)

#@ base/array.jl:208-208
unsetindex!(A::Array, i::Integer) = unsetindex!(A, to_index(i))

#@ base/array.jl:209-214
function unsetindex!(A::Array, i::Int)
    @inline
    @boundscheck checkbounds(A, i)
    @inbounds unsetindex!(memoryref(A.ref, i))
    return A
end

#@ base/array.jl:218-218
elsize(::Type{A}) where {T,A<:Array{T}} = aligned_sizeof(T)

#@ base/array.jl:219-225
function elsize(::Type{Ptr{T}}) where T
    # this only must return something valid for values which satisfy is_valid_intrinsic_elptr(T),
    # which includes Any and most concrete datatypes
    T === Any && return sizeof(Ptr{Any})
    T isa DataType || sizeof(Any) # throws
    return LLT_ALIGN(Core.sizeof(T), datatype_alignment(T))
end

#@ base/array.jl:226-226
elsize(::Type{Union{}}) = 0

#@ base/array.jl:227-227
elsize(::Type{Union{}}, slurp...) = throw(MethodError(elsize, (Union{}, slurp...)))

#@ base/array.jl:229-229
sizeof(a::Array) = length(a) * elsize(typeof(a)) # n.b. this ignores bitsunion bytes, as a historical fact

#@ base/array.jl:231-237
function isassigned(a::Array, i::Int...)
    @inline
    @_noub_if_noinbounds_meta
    @boundscheck checkbounds(Bool, a, i...) || return false
    ii = _sub2ind(size(a), i...)
    return @inbounds isassigned(memoryrefnew(a.ref, ii, false))
end

#@ base/array.jl:239-244
function isassigned(a::Vector, i::Int) # slight compiler simplification for the most common case
    @inline
    @_noub_if_noinbounds_meta
    @boundscheck checkbounds(Bool, a, i) || return false
    return @inbounds isassigned(memoryrefnew(a.ref, i, false))
end

#@ base/array.jl:259-264
function unsafe_copyto!(dest::Ptr{T}, src::Ptr{T}, n) where T
    # Do not use this to copy data between pointer arrays.
    # It can't be made safe no matter how carefully you checked.
    memmove(dest, src, n * aligned_sizeof(T))
    return dest
end

#@ base/array.jl:276-280
function unsafe_copyto!(dest::Array, doffs, src::Array, soffs, n)
    n == 0 && return dest
    unsafe_copyto!(memoryref(dest.ref, doffs), memoryref(src.ref, soffs), n)
    return dest
end

#@ base/array.jl:288-289
copyto!(dest::Array, doffs::Integer, src::Array, soffs::Integer, n::Integer) =
    (@_propagate_inbounds_meta; _copyto_impl!(dest, doffs, src, soffs, n))

#@ base/array.jl:290-291
copyto!(dest::Array, doffs::Integer, src::Memory, soffs::Integer, n::Integer) =
    (@_propagate_inbounds_meta; _copyto_impl!(dest, doffs, src, soffs, n))

#@ base/array.jl:292-293
copyto!(dest::Memory, doffs::Integer, src::Array, soffs::Integer, n::Integer) =
    (@_propagate_inbounds_meta; _copyto_impl!(dest, doffs, src, soffs, n))

#@ base/array.jl:296-297
copyto!(dest::Array{T}, doffs::Integer, src::Array{T}, soffs::Integer, n::Integer) where {T} =
    (@_propagate_inbounds_meta; _copyto_impl!(dest, doffs, src, soffs, n))

#@ base/array.jl:299-315
function _copyto_impl!(dest::Union{Array,Memory}, doffs::Integer, src::Union{Array,Memory}, soffs::Integer, n::Integer)
    @inline
    n == 0 && return dest
    n > 0 || _throw_argerror("Number of elements to copy must be non-negative.")
    @boundscheck checkbounds(dest, doffs)
    @boundscheck n <= length(dest) - doffs + 1 || throw_boundserror(dest, length(dest) + 1)
    @boundscheck checkbounds(src, soffs)
    @boundscheck n <= length(src) - soffs + 1 || throw_boundserror(src, length(src) + 1)
    doffs = Int(doffs)
    soffs = Int(soffs)
    n = Int(n)
    @inbounds let dest = memoryref(dest isa Array ? getfield(dest, :ref) : dest, doffs),
                  src = memoryref(src isa Array ? getfield(src, :ref) : src, soffs)
        unsafe_copyto!(dest, src, n)
    end
    return dest
end

#@ base/array.jl:321-321
_throw_argerror(s) = (@noinline; throw(ArgumentError(s)))

#@ base/array.jl:323-323
_copyto2arg!(dest, src) = copyto!(dest, firstindex(dest), src, firstindex(src), length(src))

#@ base/array.jl:325-325
copyto!(dest::Array, src::Array) = _copyto2arg!(dest, src)

#@ base/array.jl:326-326
copyto!(dest::Array, src::Memory) = _copyto2arg!(dest, src)

#@ base/array.jl:327-327
copyto!(dest::Memory, src::Array) = _copyto2arg!(dest, src)

#@ base/array.jl:330-330
copyto!(dest::Array{T}, src::Array{T}) where {T} = _copyto2arg!(dest, src)

#@ base/array.jl:331-331
copyto!(dest::Array{T}, src::Memory{T}) where {T} = _copyto2arg!(dest, src)

#@ base/array.jl:332-332
copyto!(dest::Memory{T}, src::Array{T}) where {T} = _copyto2arg!(dest, src)

#@ base/array.jl:368-372
function fill!(A::AbstractArray{T}, x) where T
    @inline
    xT = x isa T ? x : convert(T, x)::T
    return _fill!(A, xT)
end

#@ base/array.jl:373-378
function _fill!(A::AbstractArray{T}, x::T) where T
    for i in eachindex(A)
        A[i] = x
    end
    return A
end

#@ base/array.jl:402-410
function _take!(dst::Array{T,N}, src::Array{T,N}) where {T,N}
    if getfield(dst, :ref) !== getfield(src, :ref)
        setfield!(dst, :ref, getfield(src, :ref))
    end
    if getfield(dst, :size) !== getfield(src, :size)
        setfield!(dst, :size, getfield(src, :size))
    end
    return dst
end

#@ base/array.jl:414-414
similar(a::Vector{T}) where {T}                    = Vector{T}(undef, size(a,1))

#@ base/array.jl:415-415
similar(a::Matrix{T}) where {T}                    = Matrix{T}(undef, size(a,1), size(a,2))

#@ base/array.jl:416-416
similar(a::Vector{T}, S::Type) where {T}           = Vector{S}(undef, size(a,1))

#@ base/array.jl:417-417
similar(a::Matrix{T}, S::Type) where {T}           = Matrix{S}(undef, size(a,1), size(a,2))

#@ base/array.jl:418-418
similar(a::Array{T}, m::Int) where {T}              = Vector{T}(undef, m)

#@ base/array.jl:463-470
function getindex(::Type{Any}, @nospecialize vals...)
    @_effect_free_terminates_locally_meta
    a = Vector{Any}(undef, length(vals))
    @_safeindex for i = 1:length(vals)
        a[i] = vals[i]
    end
    return a
end

#@ base/array.jl:471-471
getindex(::Type{Any}) = Vector{Any}()

#@ base/array.jl:482-482
to_dim(d::Integer) = d

#@ base/array.jl:483-483
to_dim(d::OneTo) = last(d)

#@ base/array.jl:581-581
function fill end

#@ base/array.jl:587-587
fill(v, dims::Tuple{}) = (a=Array{typeof(v),0}(undef, dims); fill!(a, v); a)

#@ base/array.jl:608-608
function zeros end

#@ base/array.jl:629-629
function ones end

#@ base/array.jl:631-653 made 642
function zeros(::Type{T}, dims::Tuple{}) where T
    a = Array{T}(undef)
    fill!(a, zero(T))
    return a
end

#@ base/array.jl:631-653 made 642
function ones(::Type{T}, dims::Tuple{}) where T
    a = Array{T}(undef)
    fill!(a, one(T))
    return a
end

#@ base/array.jl:657-657
convert(::Type{T}, a::AbstractArray) where {T<:Array} = a isa T ? a : T(a)::T

#@ base/array.jl:659-659
promote_rule(a::Type{Array{T,n}}, b::Type{Array{S,n}}) where {T,n,S} = el_same(promote_type(T,S), a, b)

#@ base/array.jl:664-664
Array{T,N}(x::AbstractArray{S,N})         where {T,N,S} = copyto_axcheck!(Array{T,N}(undef, size(x)), x)

#@ base/array.jl:665-665
AbstractArray{T,N}(A::AbstractArray{S,N}) where {T,N,S} = copyto_axcheck!(similar(A,T), A)

#@ base/array.jl:684-684
collect(::Type{T}, itr) where {T} = _collect(T, itr, IteratorSize(itr))

#@ base/array.jl:688-694
function _collect(::Type{T}, itr, isz::SizeUnknown) where T
    a = Vector{T}()
    for x in itr
        push!(a, x)
    end
    return a
end

#@ base/array.jl:697-697
_similar_for(c, ::Type{T}, itr, isz, shp) where {T} = similar(c, T)

#@ base/array.jl:699-699
_similar_shape(itr, ::SizeUnknown) = nothing

#@ base/array.jl:700-700
_similar_shape(itr, ::HasLength) = length(itr)::Integer

#@ base/array.jl:701-701
_similar_shape(itr, ::HasShape) = axes(itr)

#@ base/array.jl:703-704
_similar_for(c::AbstractArray, ::Type{T}, itr, ::SizeUnknown, ::Nothing) where {T} =
    similar(c, T, 0)
