# Compare the same tree with data already in consumption order. Each
# 16-word row contains the next word of all sixteen original leaves.
# The extra buffer belongs to this experiment alone.
module Layout
using ..Packed, ..Sum8, ..Compare8
using Random
const quad = Packed.quad
const close = Packed.close
const V4 = Packed.V4
@inline add(a::V4,b::V4) = Base.llvmcall("""
    %t = fadd <4 x double> %0, %1
    ret <4 x double> %t
    """,V4,Tuple{V4,V4},a,b)

function pack!(b,a)
    @assert length(a)==length(b)==16384 && b!==a
    for k=0:1023, i=0:15
        @inbounds b[1+i+16k] = a[1+k+1024i]
    end
    b
end

@noinline function ready(b::Vector{Float64})
    @assert length(b)==16384
    x,y,z,t = quad(b,1),quad(b,5),quad(b,9),quad(b,13)
    for i=17:16:16384
        x = add(x,quad(b,i))
        y = add(y,quad(b,i+4))
        z = add(z,quad(b,i+8))
        t = add(t,quad(b,i+12))
    end
    Sum8.fixnan((close(x)+close(y))+(close(z)+close(t)))
end

struct IncludingCopy
    buf::Vector{Float64}
end
(f::IncludingCopy)(a) = ready(pack!(f.buf,a))

function report()
    rng = Xoshiro(20261228)
    a = randn(rng,16384)
    b = pack!(similar(a),a)
    fs = (Compare8.plain,Compare8.packed,sum8,Packed.packed16,IncludingCopy(similar(a)),ready)
    data = (a,a,a,a,a,b)
    expected = Compare8.bits(Compare8.plain(a))
    for (f,x) in zip(fs,data)
        f === Compare8.packed || @assert Compare8.bits(f(x)) == expected
    end
    ref = [Compare8.sample(f,x,128)[2] for (f,x) in zip(fs,data)]
    times = [Float64[] for f in fs]
    for j=1:13, i in randperm(rng,length(fs))
        t,z = Compare8.sample(fs[i],data[i],128)
        @assert z == ref[i]
        push!(times[i],t)
    end
    println("16384 Float64, native, 13 batches, ns/element, median [quartiles]")
    for (name,ts) in zip(("ordered","Base","sum8","packed16","copy + ready","ready"),times)
        sort!(ts)
        println(name,"   ",round(ts[7];digits=4),"  ",round.(ts[[4,10]];digits=4))
    end
end
end
