# Exercise both ends of a vector's index range under --check-bounds=yes.
# These are small arrays even when the indices cannot be represented as Int.
module Edges
include(joinpath(first(ARGS), "test", "testhelpers", "OffsetArrays.jl"))
using .OffsetArrays

struct ShiftedBytes{T<:Integer} <: AbstractVector{UInt8}
    data::Vector{UInt8}
    start::T
end
Base.size(b::ShiftedBytes) = size(b.data)
function Base.axes(b::ShiftedBytes{T}) where T
    last = T(big(b.start) + length(b.data) - 1)
    return (Base.IdentityUnitRange(b.start:last),)
end
Base.getindex(b::ShiftedBytes, i::Integer) = b.data[Int(big(i) - b.start) + 1]

function check()
    count = 0
    for len in (3,127,255,256,257,258,511,512,1535,1536,1537,2048,2051,4097)
        for pos in unique((1,256,257,1024,1536,len-2)), valid in (true,false)
            pos + 2 > len && continue
            data = fill(0x61, len)
            data[pos:pos+2] .= (0xe0, 0xa0, valid ? 0x80 : 0x41)
            for T in (UInt8,Int8,UInt16,Int16,UInt32,Int32,UInt,Int,UInt128,Int128,BigInt)
                if T === BigInt || typemax(T) >= len
                    v = view(data,T(1):T(len))
                    @assert isvalid(String,v) === valid (T,len,pos,valid)
                    count += 1
                end
                T === BigInt && continue
                # The length itself must be representable by the axis.
                typemax(T) >= len || continue
                for start in (typemin(T), T(big(typemax(T)) - len + 1))
                    v = ShiftedBytes(data,start)
                    @assert isvalid(String,v) === valid (T,start,len,pos,valid)
                    count += 1
                end
            end
            @assert isvalid(String,OffsetVector(data,typemax(Int)-len)) === valid
            count += 1
        end
    end
    println("Edge checks: ", count)
end
check()
end
