using Random,InteractiveUtils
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
@inline function full(a,b,n,v::Val{N},m::Val{M},::Val{U}) where {N,M,U}
    w=N*M
    x=row(a,b,v,m)
    i=w
    while i+(U-1)*w<n
        for j=0:U-1
            x=pushrow(a,b+i+j*w,x,v,m)
        end
        i+=U*w
    end
    if U>1
        while i<n
            x=pushrow(a,b+i,x,v,m)
            i+=w
        end
    end
    merge(x)
end
@inline function chain(a,b,n)
    y=@inbounds a[b+1]
    for i=2:n
        y+=@inbounds a[b+i]
    end
    y
end
struct Shape{W,N,U,B,R} end
@noinline function calc(f::Shape{W,N,U,B,R},a,b,n) where {W,N,U,B,R}
    if n>B
        m=(n+1)>>>1
        return calc(f,a,b,m)+calc(f,a,b+m,n-m)
    end
    if n<W
        return chain(a,b,n)
    end
    q=n & -W
    z=full(a,b,q,Val(N),Val(W÷N),Val(U))
    if R==1
        return q==n ? z : z+chain(a,b+q,n-q)
    else
        for i=q+1:n
            z+=@inbounds a[b+i]
        end
        return z
    end
end
@noinline (f::Shape)(a) = calc(f,a,0,length(a))
# The race measures candidate cores. The public demo includes NaN repair.
@inline tick()=begin
    ts=Ref{NTuple{2,Int64}}()
    ccall(:clock_gettime,Cint,(Cint,Ref{NTuple{2,Int64}}),3,ts)
    ts[][1]*1_000_000_000+ts[][2]
end
function sample(f::F,a,r) where F
    z=zero(eltype(a))
    t=tick()
    for j=1:r
        z+=f(a)
    end
    (tick()-t)/(r*length(a)),z
end
function race(T,v)
    rng=Xoshiro(123)
    fs=Any[sum,[Shape{w,v,u,b,r}() for (w,u,b,r) in ((8,1,1024,1),(16,1,1024,1),(32,1,1024,1),(16,2,1024,1),(32,2,1024,1),(16,1,4096,1),(32,1,4096,1),(16,1,1024,2),(32,1,1024,2))]...]
    println(T," v=",v)
    for n in (16,21,32,47,64,127,256,1024,1025,2049,4096,16384,2^20)
        a=randn(rng,T,n)
        k=max(1,2^18÷n)
        expected=[sample(f,a,k)[2] for f in fs]
        times=[Float64[] for f in fs]
        for _=1:7, j in randperm(rng,length(fs))
            ti,z=sample(fs[j],a,k)
            @assert z==expected[j]
            push!(times[j],ti)
        end
        t=map(x->sort!(x)[4],times)
        println(rpad(n,8),join(lpad.(round.([t[1];t[2:end]./t[1]];digits=3),7)))
    end
end
for T in (Float64,Float32)
    Base.invokelatest(sum,zeros(T,66))
end
race(Float64,parse(Int,ARGS[1]))
race(Float32,parse(Int,ARGS[1])*2)
