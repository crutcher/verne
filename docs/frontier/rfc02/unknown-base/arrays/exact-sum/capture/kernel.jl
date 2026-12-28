# Optional native case for exactly 16 full leaves. Load four contiguous
# words from each of four leaves, then transpose within registers.
module Packed
using ..Sum8
const V4 = NTuple{4,VecElement{Float64}}
@inline quad(a,i) = GC.@preserve a unsafe_load(Ptr{V4}(pointer(a,i)))
@inline close(v::V4) = (v[1].value+v[2].value)+(v[3].value+v[4].value)
@inline function first4(a,k)
    p,q,r,s = quad(a,k),quad(a,k+1024),quad(a,k+2048),quad(a,k+3072)
    Base.llvmcall("""
        %ab0 = shufflevector <4 x double> %0, <4 x double> %1, <4 x i32> <i32 0,i32 4,i32 2,i32 6>
        %ab1 = shufflevector <4 x double> %0, <4 x double> %1, <4 x i32> <i32 1,i32 5,i32 3,i32 7>
        %cd0 = shufflevector <4 x double> %2, <4 x double> %3, <4 x i32> <i32 0,i32 4,i32 2,i32 6>
        %cd1 = shufflevector <4 x double> %2, <4 x double> %3, <4 x i32> <i32 1,i32 5,i32 3,i32 7>
        %r0 = shufflevector <4 x double> %ab0, <4 x double> %cd0, <4 x i32> <i32 0,i32 1,i32 4,i32 5>
        %r1 = shufflevector <4 x double> %ab1, <4 x double> %cd1, <4 x i32> <i32 0,i32 1,i32 4,i32 5>
        %r2 = shufflevector <4 x double> %ab0, <4 x double> %cd0, <4 x i32> <i32 2,i32 3,i32 6,i32 7>
        %r3 = shufflevector <4 x double> %ab1, <4 x double> %cd1, <4 x i32> <i32 2,i32 3,i32 6,i32 7>
        %a = fadd <4 x double> %r0, %r1
        %c = fadd <4 x double> %a, %r2
        %d = fadd <4 x double> %c, %r3
        ret <4 x double> %d
        """,V4,Tuple{V4,V4,V4,V4},p,q,r,s)
end
@inline function step4x4(a,k,x)
    p,q,r,s = quad(a,k),quad(a,k+1024),quad(a,k+2048),quad(a,k+3072)
    Base.llvmcall("""
        %ab0 = shufflevector <4 x double> %1, <4 x double> %2, <4 x i32> <i32 0,i32 4,i32 2,i32 6>
        %ab1 = shufflevector <4 x double> %1, <4 x double> %2, <4 x i32> <i32 1,i32 5,i32 3,i32 7>
        %cd0 = shufflevector <4 x double> %3, <4 x double> %4, <4 x i32> <i32 0,i32 4,i32 2,i32 6>
        %cd1 = shufflevector <4 x double> %3, <4 x double> %4, <4 x i32> <i32 1,i32 5,i32 3,i32 7>
        %r0 = shufflevector <4 x double> %ab0, <4 x double> %cd0, <4 x i32> <i32 0,i32 1,i32 4,i32 5>
        %r1 = shufflevector <4 x double> %ab1, <4 x double> %cd1, <4 x i32> <i32 0,i32 1,i32 4,i32 5>
        %r2 = shufflevector <4 x double> %ab0, <4 x double> %cd0, <4 x i32> <i32 2,i32 3,i32 6,i32 7>
        %r3 = shufflevector <4 x double> %ab1, <4 x double> %cd1, <4 x i32> <i32 2,i32 3,i32 6,i32 7>
        %a = fadd <4 x double> %0, %r0
        %b = fadd <4 x double> %a, %r1
        %c = fadd <4 x double> %b, %r2
        %d = fadd <4 x double> %c, %r3
        ret <4 x double> %d
        """,V4,Tuple{V4,V4,V4,V4,V4},x,p,q,r,s)
end
@noinline function slab(a,b)
    x = first4(a,b+1)
    y = first4(a,b+4097)
    for i=5:4:1024
        x = step4x4(a,b+i,x)
        y = step4x4(a,b+4096+i,y)
    end
    close(x)+close(y)
end
@noinline function packed16(a::Vector{Float64})
    length(a)==16384 || return sum8(a)
    Sum8.fixnan(slab(a,0)+slab(a,8192))
end
end
using .Packed: packed16
