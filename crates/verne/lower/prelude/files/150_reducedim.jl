# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reducedim.jl:6-6
reduced_index(i::OneTo{T}) where {T} = OneTo(one(T))

#@ base/reducedim.jl:7-7
reduced_index(i::Union{Slice, IdentityUnitRange}) = oftype(i, first(i):first(i))

#@ base/reducedim.jl:8-14
reduced_index(i::AbstractUnitRange) =
    throw(ArgumentError(
"""
No method is implemented for reducing index range of type $(typeof(i)). Please implement
reduced_index for this index type or report this as an issue.
"""
    ))

#@ base/reducedim.jl:15-15
reduced_indices(a::AbstractArrayOrBroadcasted, region) = reduced_indices(axes(a), region)

#@ base/reducedim.jl:18-18
reduced_indices0(a::AbstractArray, region) = reduced_indices0(axes(a), region)

#@ base/reducedim.jl:20-23
function reduced_indices(axs::Indices{N}, region) where N
    _check_valid_region(region)
    ntuple(d -> d in region ? reduced_index(axs[d]) : axs[d], Val(N))
end

#@ base/reducedim.jl:25-28
function reduced_indices0(axs::Indices{N}, region) where N
    _check_valid_region(region)
    ntuple(d -> d in region && !isempty(axs[d]) ? reduced_index(axs[d]) : axs[d], Val(N))
end

#@ base/reducedim.jl:30-35
function _check_valid_region(region)
    for d in region
        isa(d, Integer) || throw(ArgumentError("reduced dimension(s) must be integers"))
        d < 1 && throw(ArgumentError("region dimension(s) must be ≥ 1, got $d"))
    end
end

#@ base/reducedim.jl:41-43 made 42
(initarray!(a::AbstractArray{T}, ::Any, ::typeof(add_sum), init::Bool, src::AbstractArray) where T) = begin
        init && fill!(a, zero(T))
        a
    end

#@ base/reducedim.jl:41-43 made 42
(initarray!(a::AbstractArray{T}, ::Any, ::typeof(mul_prod), init::Bool, src::AbstractArray) where T) = begin
        init && fill!(a, one(T))
        a
    end

#@ base/reducedim.jl:45-46
initarray!(a::AbstractArray{T}, f, ::Union{typeof(min),typeof(max),typeof(_extrema_rf)},
    init::Bool, src::AbstractArray) where {T} = (init && mapfirst!(f, a, src); a)

#@ base/reducedim.jl:48-50 made 49
initarray!(a::AbstractArray, ::Any, ::typeof(and_all), init::Bool, src::AbstractArray) = begin
        init && fill!(a, true)
        a
    end

#@ base/reducedim.jl:48-50 made 49
initarray!(a::AbstractArray, ::Any, ::typeof(or_any), init::Bool, src::AbstractArray) = begin
        init && fill!(a, false)
        a
    end

#@ base/reducedim.jl:52-52
reducedim_initarray(A::AbstractArrayOrBroadcasted, region, init, ::Type{R}) where {R} = fill!(similar(A,R,reduced_indices(A,region)), init)

#@ base/reducedim.jl:53-53
reducedim_initarray(A::AbstractArrayOrBroadcasted, region, init::T) where {T} = reducedim_initarray(A, region, init, T)

#@ base/reducedim.jl:59-59
promote_union(T::Union) = promote_type(promote_union(T.a), promote_union(T.b))

#@ base/reducedim.jl:60-60
promote_union(T) = T

#@ base/reducedim.jl:62-62
_realtype(::Type{<:Complex}) = Real

#@ base/reducedim.jl:63-63
_realtype(::Type{Complex{T}}) where T<:Real = T

#@ base/reducedim.jl:64-64
_realtype(T::Type) = T

#@ base/reducedim.jl:65-65
_realtype(::Union{typeof(abs),typeof(abs2)}, T) = _realtype(T)

#@ base/reducedim.jl:66-66
_realtype(::Any, T) = T

#@ base/reducedim.jl:68-70
function reducedim_init(f, op::Union{typeof(+),typeof(add_sum)}, A::AbstractArray, region)
    _reducedim_init(f, op, zero, sum, A, region)
end

#@ base/reducedim.jl:71-73
function reducedim_init(f, op::Union{typeof(*),typeof(mul_prod)}, A::AbstractArray, region)
    _reducedim_init(f, op, one, prod, A, region)
end

#@ base/reducedim.jl:74-85
function _reducedim_init(f, op, fv, fop, A, region)
    T = _realtype(f, promote_union(eltype(A)))
    if T !== Any && applicable(zero, T)
        x = f(zero(T))
        z = op(fv(x), fv(x))
        Tr = z isa T ? T : typeof(z)
    else
        z = fv(fop(f, A))
        Tr = typeof(z)
    end
    return reducedim_initarray(A, region, z, Tr)
end

#@ base/reducedim.jl:88-129 made 89
function reducedim_init(f, op::typeof(min), A::AbstractArray, region)
    ri = reduced_indices(A, region)
    any((i->isempty(axes(A, i))), region) && _empty_reduce_error()
    A1 = view(A, ri...)
    if isempty(A1)
        return map(f, A1)
    else
        v0 = mapreduce(f, max, A1)
        T = _realtype(f, promote_union(eltype(A)))
        Tr = if v0 isa T
                T
            else
                typeof(v0)
            end
        if v0 isa Number && isnan(v0)
            v0 = oftype(v0, Inf)
        elseif isunordered(v0)
            Tnm = nonmissingtype(Tr)
            if Tnm !== Union{} && Tnm <: Union{BitInteger, IEEEFloat, BigFloat}
                v0 = typemax(Tnm)
            elseif !(all(isunordered, A1))
                v0 = mapreduce(f, max, Iterators.filter(!isunordered, A1))
            end
        end
        Tr = if v0 isa T
                T
            else
                typeof(v0)
            end
        return reducedim_initarray(A, region, v0, Tr)
    end
end

#@ base/reducedim.jl:88-129 made 89
function reducedim_init(f, op::typeof(max), A::AbstractArray, region)
    ri = reduced_indices(A, region)
    any((i->isempty(axes(A, i))), region) && _empty_reduce_error()
    A1 = view(A, ri...)
    if isempty(A1)
        return map(f, A1)
    else
        v0 = mapreduce(f, min, A1)
        T = _realtype(f, promote_union(eltype(A)))
        Tr = if v0 isa T
                T
            else
                typeof(v0)
            end
        if v0 isa Number && isnan(v0)
            v0 = oftype(v0, -Inf)
        elseif isunordered(v0)
            Tnm = nonmissingtype(Tr)
            if Tnm !== Union{} && Tnm <: Union{BitInteger, IEEEFloat, BigFloat}
                v0 = typemin(Tnm)
            elseif !(all(isunordered, A1))
                v0 = mapreduce(f, min, Iterators.filter(!isunordered, A1))
            end
        end
        Tr = if v0 isa T
                T
            else
                typeof(v0)
            end
        return reducedim_initarray(A, region, v0, Tr)
    end
end

#@ base/reducedim.jl:131-171
function reducedim_init(f::ExtremaMap, op::typeof(_extrema_rf), A::AbstractArray, region)
    # First compute the reduce indices. This will throw an ArgumentError
    # if any region is invalid
    ri = reduced_indices(A, region)

    # Next, throw if reduction is over a region with length zero
    any(i -> isempty(axes(A, i)), region) && _empty_reduce_error()

    # Make a view of the first slice of the region
    A1 = view(A, ri...)

    isempty(A1) && return map(f, A1)
    # use the max/min of the first slice as initial value for non-empty cases
    v0 = reverse(mapreduce(f, op, A1)) # turn minmax to maxmin

    T = _realtype(f.f, promote_union(eltype(A)))
    Tmin = v0[1] isa T ? T : typeof(v0[1])
    Tmax = v0[2] isa T ? T : typeof(v0[2])

    # but NaNs and missing need to be avoided as initial values
    if v0[1] isa Number && isnan(v0[1])
        # v0 is NaN
        v0 = oftype(v0[1], Inf), oftype(v0[2], -Inf)
    elseif isunordered(v0[1])
        # v0 is missing or a third-party unordered value
        Tminnm = nonmissingtype(Tmin)
        Tmaxnm = nonmissingtype(Tmax)
        if Tminnm !== Union{} && Tmaxnm !== Union{} &&
            Tminnm <: Union{BitInteger, IEEEFloat, BigFloat} &&
            Tmaxnm <: Union{BitInteger, IEEEFloat, BigFloat}
            v0 = (typemax(Tminnm), typemin(Tmaxnm))
        elseif !all(isunordered, A1)
            v0 = reverse(mapreduce(f, op, Iterators.filter(!isunordered, A1)))
        end
    end
    # v0 may have changed type.
    Tmin = v0[1] isa T ? T : typeof(v0[1])
    Tmax = v0[2] isa T ? T : typeof(v0[2])

    return reducedim_initarray(A, region, v0, Tuple{Tmin,Tmax})
end

#@ base/reducedim.jl:173-174
reducedim_init(f::Union{typeof(abs),typeof(abs2)}, op::typeof(max), A::AbstractArray{T}, region) where {T} =
    reducedim_initarray(A, region, zero(f(zero(T))), _realtype(f, T))

#@ base/reducedim.jl:176-176
reducedim_init(f, op::typeof(and_all), A::AbstractArrayOrBroadcasted, region) = reducedim_initarray(A, region, true)

#@ base/reducedim.jl:177-177
reducedim_init(f, op::typeof(or_any), A::AbstractArrayOrBroadcasted, region) = reducedim_initarray(A, region, false)

#@ base/reducedim.jl:180-180
reducedim_init(f, op::typeof(&), A::AbstractArrayOrBroadcasted, region) = reducedim_initarray(A, region, true)

#@ base/reducedim.jl:181-181
reducedim_init(f, op::typeof(|), A::AbstractArrayOrBroadcasted, region) = reducedim_initarray(A, region, false)

#@ base/reducedim.jl:185-199 made 191
function reducedim_init(f, op::Union{typeof(+), typeof(add_sum)}, A::Union{AbstractArray{ComplexF16}, AbstractArray{ComplexF32}, AbstractArray{ComplexF64}, AbstractArray{Complex{Int128}}, AbstractArray{Complex{Int16}}, AbstractArray{Complex{Int32}}, AbstractArray{Complex{Int64}}, AbstractArray{Complex{Int8}}, AbstractArray{Complex{UInt128}}, AbstractArray{Complex{UInt16}}, AbstractArray{Complex{UInt32}}, AbstractArray{Complex{UInt64}}, AbstractArray{Complex{UInt8}}, AbstractArray{Float16}, AbstractArray{Float32}, AbstractArray{Float64}, AbstractArray{Int128}, AbstractArray{Int16}, AbstractArray{Int32}, AbstractArray{Int64}, AbstractArray{Int8}, AbstractArray{UInt128}, AbstractArray{UInt16}, AbstractArray{UInt32}, AbstractArray{UInt64}, AbstractArray{UInt8}}, region)
    z = zero(f(zero(eltype(A))))
    reducedim_initarray(A, region, op(z, z))
end
