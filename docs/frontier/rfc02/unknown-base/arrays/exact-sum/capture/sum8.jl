# julia -O2 --startup-file=no --threads=1 -C native sum8.jl
# One-based array, zero-based cuts. A segment (b,e] starts at a[b+1].
# Use only the pairwise reduction's own cuts. No @simd or fast math.
module Sum8
export sum8

@inline half(b, e) = b + (((e-b)+1) >>> 1)
@inline function cuts4(b, e)
    m = half(b,e)
    (b, half(b,m), m, half(m,e), e)
end
@inline function cuts8(b, e)
    i,j,k,l,r = cuts4(b,e)
    (i, half(i,j), j, half(j,k), k, half(k,l), l, half(l,r), r)
end

@inline join4(x,i) = (x[i]+x[i+1]) + (x[i+2]+x[i+3])
@inline combine(x,::Val{4}) = join4(x,1)
@inline combine(x,::Val{8}) = join4(x,1) + join4(x,5)
@inline initial(a,c,w) = ntuple(j -> @inbounds(a[c[j]+1]), w)
@inline advance(a,c,w,x,k) = ntuple(j -> x[j]+@inbounds(a[c[j]+k]), w)
@inline function finish(a,c,w,x,q)
    # A short lane does no arithmetic and makes no extra read.
    ntuple(j -> c[j]+q < c[j+1] ? x[j]+@inbounds(a[c[j+1]]) : x[j], w)
end

@noinline function lanes(a, c, w, q)
    x = initial(a,c,w)
    k = 1
    while k < q
        k += 1
        x = advance(a,c,w,x,k)
    end
    combine(finish(a,c,w,x,q),w)
end

@noinline function ordered(a,b,e)
    x = @inbounds a[b+1]
    k = b+1
    while k < e
        k += 1
        x += @inbounds a[k]
    end
    x
end

@noinline function node(a,b,e)
    n = e-b
    if n <= 1024
        return ordered(a,b,e)
    elseif 4100 <= n <= 8192
        return lanes(a,cuts8(b,e),Val(8),n >>> 3)
    elseif 2050 <= n <= 4096
        return lanes(a,cuts4(b,e),Val(4),n >>> 2)
    end
    m = half(b,e)
    node(a,b,m) + node(a,m,e)
end

# The RFC canonicalizes arithmetic NaNs. A singleton is a raw load.
@inline fixnan(x::Float64) = reinterpret(UInt64,x) & 0x7fffffffffffffff > 0x7ff0000000000000 ?
    reinterpret(Float64,0x7ff8000000000000) : x
@inline fixnan(x::Float32) = reinterpret(UInt32,x) & 0x7fffffff > 0x7f800000 ?
    reinterpret(Float32,0x7fc00000) : x

@noinline function sum8(a::Vector{T}) where T<:Union{Float32,Float64}
    n = length(a)
    n == 0 && return zero(T)
    n == 1 && return @inbounds a[1]
    fixnan(node(a,0,n))
end
end
using .Sum8

# Everything below this point is a standalone comparison on stock Julia.
module Compare8
using ..Sum8
using Random, InteractiveUtils

@noinline function sequential(a,b,e)
    e-b <= 1024 && return Sum8.ordered(a,b,e)
    m = b + cld(e-b,2)
    sequential(a,b,m) + sequential(a,m,e)
end

@noinline function plain(a)
    isempty(a) && return zero(eltype(a))
    x = sequential(a,0,length(a))
    length(a)==1 ? x : Sum8.fixnan(x)
end
bits(x::Float32) = UInt64(reinterpret(UInt32,x))
bits(x::Float64) = reinterpret(UInt64,x)
packed(a) = Base.@noinline sum(a)

# Use a thread clock to exclude preemption where available. On other
# systems fall back to elapsed time.
@inline function tick()
    if Sys.islinux() && Sys.WORD_SIZE == 64
        ts = Ref{NTuple{2,Int64}}()
        ccall(:clock_gettime,Cint,(Cint,Ref{NTuple{2,Int64}}),3,ts) == 0 || error("clock")
        return ts[][1]*1_000_000_000 + ts[][2]
    end
    time_ns()
end

function sample(f::F,a,r) where F
    z = UInt64(0)
    t = tick()
    for i in 1:r
        z += bits(f(a))
    end
    delta = tick()-t
    delta/(length(a)*r),z
end

function table(T)
    rng = Xoshiro(20261228)
    args = (identity,Base.add_sum,T[1],1,1,1024)
    asm = sprint(io -> code_native(io,Base.mapreduce_impl,typeof(args);
        dump_module=false,debuginfo=:none,binary=true,syntax=:intel))
    countpacked = count(r"\bv?addp[sd]\b",asm)
    println(T,"   packed additions in Base kernel = ",countpacked)
    println("n           ordered       Base       sum8    ordered/sum8    sum8/Base")
    cases = (plain,packed,sum8)
    for n in (64,1024,2049,2050,4096,4099,4100,16384,16385,2^24)
        a = randn(rng,T,n)
        @assert bits(plain(a)) == bits(sum8(a))
        @assert (@allocated sum8(a)) == 0
        reps = max(1,2^20 ÷ n)
        ref = [sample(f,a,reps)[2] for f in cases]
        times = [Float64[] for _ in cases]
        for j in 1:9, k in randperm(rng,3)
            t,z = sample(cases[k],a,reps)
            @assert z == ref[k]
            push!(times[k],t)
        end
        u,v,w = [sort!(s)[5] for s in times]
        println(rpad(n,10),join(lpad.(round.([u,v,w,u/w,w/v];digits=4),11)," "))
    end
end
function witness(T)
    a = zeros(T,66)
    a[3] = T(2)^precision(T)*2
    a[4] = one(T)
    a[35] = -a[3]
    a
end
function report()
    println(VERSION," ",Sys.CPU_NAME,"   median ns/element (",
        Sys.islinux() && Sys.WORD_SIZE == 64 ? "thread" : "elapsed",")")
    for T in (Float64,Float32)
        a = witness(T)
        println("66 words, ordered ",plain(a),", Base ",packed(a),", sum8 ",sum8(a))
        @assert bits(plain(a)) == bits(sum8(a))
        table(T)
    end
end
end

if abspath(PROGRAM_FILE) == @__FILE__
    # Install sum in isolation before compiling any direct caller.
    Base.invokelatest(sum,Compare8.witness(Float64))
    Base.invokelatest(sum,Compare8.witness(Float32))
    Compare8.report()
end
