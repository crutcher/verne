# Stock Julia 1.14.0-rc2. Run as a script or include this file.
# fixed_sum(Vector) is the installed machine path. The scalar fallback
# in --compile=min and the pure mapped methods share the same tree.
module StableSum
export fixed_sum, plain_sum
const V{N,T} = NTuple{N,VecElement{T}}
@generated function padd(x::V{N,T},y::V{N,T}) where {N,T}
    vt = "<$N x $(T==Float64 ? "double" : "float")>"
    ir = "%z = fadd $vt %0, %1\nret $vt %z"
    :(Base.llvmcall($ir,V{N,T},Tuple{V{N,T},V{N,T}},x,y))
end
@inline function finish(x::V{N,T}) where {N,T}
    N==1 && return x[1].value
    a = ntuple(i->x[i],Val(N÷2));b=ntuple(i->x[i+N÷2],Val(N÷2))
    finish(padd(a,b))
end
@inline function merge(x::NTuple{M,V{N,T}}) where {M,N,T}
    M==1 && return finish(x[1])
    merge(ntuple(i->padd(x[i],x[i+M÷2]),Val(M÷2)))
end
@inline function row(a::Vector{T},b,::Val{N},m) where {T,N}
    GC.@preserve a ntuple(i->unsafe_load(Ptr{V{N,T}}(pointer(a,b+1+(i-1)*N))),m)
end
@inline function pushrow(a,k,x,v,m)
    y=row(a,k,v,m)
    ntuple(i->padd(x[i],y[i]),m)
end
const BinaryVector = Union{Vector{Float32},Vector{Float64}}
const SMALL = Base.JLOptions().compile_enabled == 3
const WIDE = Sys.ARCH == :x86_64 && unsafe_string(Base.JLOptions().cpu_target) == "native"
@inline width(::Type{T}) where T = Val((WIDE ? 32 : 16) ÷ sizeof(T))

# Private calls use zero-based half-open cuts. The caller supplies
# one or more complete rows. No read beyond the last row is allowed.
@noinline function rows(a::Vector{T},b,q) where T
    v=width(T)
    m=Val(16÷(WIDE ? 32÷sizeof(T) : 16÷sizeof(T)))
    x=row(a,b,v,m)
    k=1
    while k<q
        x=pushrow(a,b+16*k,x,v,m)
        k+=1
    end
    merge(x)
end
@noinline function chain(a,b,e)
    x = @inbounds a[b+1]
    k = b+1
    while k < e
        k += 1
        x += @inbounds a[k]
    end
    x
end
@noinline function node(a,b,e)
    n=e-b
    n < 16 && return chain(a,b,e)
    if n<=1024
        q=n>>>4
        x=rows(a,b,q)
        j=b+16*q
        return j==e ? x : x+chain(a,j,e)
    end
    m=b+((n+1)>>>1)
    node(a,b,m)+node(a,m,e)
end
@inline repair(x::Float64) = reinterpret(UInt64,x) & 0x7fffffffffffffff > 0x7ff0000000000000 ?
    reinterpret(Float64,0x7ff8000000000000) : x
@inline repair(x::Float32) = reinterpret(UInt32,x) & 0x7fffffff > 0x7f800000 ?
    reinterpret(Float32,0x7fc00000) : x
@noinline function general_sum(a::BinaryVector)
    T=eltype(a)
    SMALL && return plain_sum(a)
    n=length(a)
    n==0 && return zero(T)
    n==1 && return @inbounds a[1]
    repair(WIDE ? both(a,0,n) : node(a,0,n))
end
# Consume r trailing additions in chunks, preserving one strict chain.
@inline function tail(a,j,r,x,::Val{D}) where D
    D==0 && return x
    if !iszero(r & D)
        @inbounds for i=1:D
            x+=a[j+i]
        end
        j+=D
    end
    tail(a,j,r,x,Val(D÷2))
end
# Native processes two sibling leaves together. Both read j words.
# The left reads one further row exactly when its complete part k
# is longer. Each result still has its own 16 columns and tail.
@noinline function united(a::Vector{T},b,c,j,k) where T
    v=width(T)
    size=Val(16÷(StableSum.WIDE ? 32÷sizeof(T) : 16÷sizeof(T)))
    x=row(a,b,v,size)
    y=row(a,c,v,size)
    i=16
    while i<j
        x=pushrow(a,b+i,x,v,size)
        y=pushrow(a,c+i,y,v,size)
        i+=16
    end
    if k>j
        x=pushrow(a,b+j,x,v,size)
    end
    merge(x),merge(y)
end
@noinline function leftadd(x,a,b,j,n)
    j==n && return x
    @inbounds y=a[b+j+1]
    x+tail(a,b+j+1,n-j-1,y,Val(8))
end
# This helper is entered only for nonempty inputs. On a recursive
# split both child lengths are at least 512.
@noinline function both(a,b,n)
    n<=1024 && return node(a,b,b+n)
    m=(n+1)>>>1
    n>2048 && return both(a,b,m)+both(a,b+m,n-m)
    k=m & -16
    j=(n-m) & -16
    x,y=united(a,b,b+m,j,k)
    leftadd(x,a,b,k,m)+leftadd(y,a,b+m,j,n-m)
end
@noinline function fixed_sum(a::BinaryVector)
    n=length(a)
    (SMALL || n<16 || n>1024) && return general_sum(a)
    q=n>>>4
    j=q<<4
    x=Base.@inline rows(a,0,q)
    if j<n
        @inbounds y=a[j+1]
        x+=tail(a,j+1,n-j-1,y,Val(8))
    end
    repair(x)
end
# The scalar definition. No artificial zero enters a nonempty sum.
function plain(a,b,n)
    if n>1024
        m=cld(n,2)
        return plain(a,b,m)+plain(a,b+m,n-m)
    end
    if n<16
        z=a[b+1]
        for j=2:n
            z+=a[b+j]
        end
        return z
    end
    bank=a[b+1:b+16]
    q=n÷16*16
    for j=16:q-1
        bank[1+j%16]+=a[b+j+1]
    end
    for d in (8,4,2,1), i=1:d
        bank[i]+=bank[i+d]
    end
    q==n ? bank[1] : bank[1]+plain(a,b+q,n-q)
end
function plain_sum(a::BinaryVector)
    T=eltype(a)
    isempty(a) && return zero(T)
    length(a)==1 && return a[1]
    repair(plain(a,0,length(a)))
end

# Fuse a map into a row. Each element is visited once from left to right.
@inline function combine(x::NTuple{N,T}) where {N,T}
    N==1 && return x[1]
    combine(ntuple(i->x[i]+x[i+N÷2],Val(N÷2)))
end
@inline function mappedrow(f,a,b)
    ntuple(i->f(@inbounds a[b+i]),Val(16))
end
@inline function mappedstep(f,a,b,x)
    y=mappedrow(f,a,b)
    ntuple(i->x[i]+y[i],Val(16))
end
@inline function rest(f,a,b,n)
    y=f(@inbounds a[b+1])
    for i=2:n
        y+=f(@inbounds a[b+i])
    end
    y
end
@noinline function mapped(f::F,a,b,n) where F
    if n>1024
        m=(n+1)>>>1
        return mapped(f,a,b,m)+mapped(f,a,b+m,n-m)
    end
    n<16 && return rest(f,a,b,n)
    x=mappedrow(f,a,b)
    i=16
    while i+16<=n
        x=mappedstep(f,a,b+i,x)
        i+=16
    end
    i==n ? combine(x) : combine(x)+rest(f,a,b+i,n-i)
end
# Contract for mapped inputs: a stable source and a scalar map returning
# one fixed Float32 or Float64 type, inferable for an empty collection.
function fixed_sum(f::F,a::Vector) where F
    isempty(a) && return fixed_sum(map(f,a))
    length(a)==1 && return f(a[1])
    repair(mapped(f,a,0,length(a)))
end
fixed_sum(g::Base.Generator{<:Vector}) = fixed_sum(g.f,g.iter)
fixed_sum(g::Base.Generator) = fixed_sum(vec(collect(g)))
fixed_sum(f,a) = fixed_sum(vec(collect(f(x) for x in a)))
end

using .StableSum
module Demo
using ..StableSum
using Random
bits(x::Float64) = reinterpret(UInt64,x)
bits(x::Float32) = UInt64(reinterpret(UInt32,x))
function witness(T)
    a=zeros(T,66)
    a[3]=T(2)^(precision(T)+1)
    a[4]=one(T)
    a[35]=-a[3]
    a
end
function fingerprint(T)
    a=witness(T)
    x=fixed_sum(a)
    @assert x===one(T) && bits(x)==bits(Base.invokelatest(fixed_sum,a))==bits(plain_sum(a))
    println(T," #3436 direct=invokelatest=",x," bits=",bits(x))
    answers=UInt64[]
    for n in (0,1,2,15,16,17,31,32,47,65,66,127,1023,1024,1025,2049)
        a=T[isodd(i) ? T(1)/T(i) : -T(i)/T(31) for i=1:n]
        x=bits(fixed_sum(a))
        @assert bits(plain_sum(a))==x==bits(fixed_sum(identity,a))==bits(fixed_sum(i for i in a))
        y=bits(fixed_sum(abs,a))
        @assert bits(fixed_sum(abs.(a)))==y==bits(fixed_sum(abs(i) for i in a))
        push!(answers,x,y)
    end
    println("words ",join(string.(answers;base=16)," "))
end
@noinline maplib(a)=sum(abs,a)
@noinline genlib(a)=sum(abs(x) for x in a)
@noinline mapnew(a)=fixed_sum(abs,a)
@noinline gennew(a)=fixed_sum(abs(x) for x in a)
@inline function tick()
    if Sys.islinux() && Sys.WORD_SIZE==64
        ts=Ref{NTuple{2,Int64}}()
        ccall(:clock_gettime,Cint,(Cint,Ref{NTuple{2,Int64}}),3,ts)==0 || error("clock")
        return ts[][1]*1_000_000_000+ts[][2]
    end
    time_ns()
end
function sample(f::F,a,r) where F
    z=UInt64(0)
    t=tick()
    for _=1:r
        z+=bits(f(a))
    end
    (tick()-t)/(r*length(a)),z
end
function measure(fs,a,rng)
    r=max(1,2^18÷length(a))
    ref=[sample(f,a,r)[2] for f in fs]
    times=[Float64[] for f in fs]
    for _=1:7,j in randperm(rng,length(fs))
        t,z=sample(fs[j],a,r)
        @assert z==ref[j]
        push!(times[j],t)
    end
    [sort!(s)[4] for s in times]
end
function times(T)
    rng=Xoshiro(7431)
    println(T," thread ns/word, median of seven shuffled batches")
    println("n                Base     fixed     ratio")
    for n in (1,2,8,15,16,17,31,32,47,64,66,127,256,511,1024,1025,2049,4096,16384,16385,2^24)
        a=randn(rng,T,n)
        n<=16384 && @assert bits(fixed_sum(a))==bits(plain_sum(a))
        u,v=measure((sum,fixed_sum),a,rng)
        println(rpad(n,11),join(lpad.(round.([u,v,v/u];digits=4),10)))
    end
    a=randn(rng,T,16384)
    @assert bits(mapnew(a))==bits(gennew(a))==bits(fixed_sum(abs.(a)))
    println("abs at 16384, map Base/fixed and generator Base/fixed  ",
        round.(measure((maplib,mapnew,genlib,gennew),a,rng);digits=4))
end
end

if abspath(PROGRAM_FILE)==@__FILE__
    if !StableSum.SMALL && !("--bits" in ARGS)
        for T in (Float64,Float32)
            Base.invokelatest(sum,Demo.witness(T))
        end
    end
    for T in (Float64,Float32)
        Demo.fingerprint(T)
        StableSum.SMALL || "--bits" in ARGS || Demo.times(T)
    end
end
