# Each size gets a separate warm, direct-call comparison. A second
# test draws sizes in random order so the branch pattern cannot be
# learned from repeating a single array.
include("fixed_sum.jl")
using Random
using .Demo: tick,bits,measure,witness

function mix(f::F,arrays,count) where F
    z=UInt64(0)
    start=tick()
    for a in arrays
        z+=bits(f(a))
    end
    (tick()-start)/count,z
end
function mixed(T,domain,rng)
    arrays=[randn(rng,T,rand(rng,domain)) for _ in 1:1024]
    count=sum(length,arrays)
    ref=[mix(f,arrays,count)[2] for f in (sum,fixed_sum)]
    times=[Float64[],Float64[]]
    for _ in 1:11, i in randperm(rng,2)
        t,z=mix((sum,fixed_sum)[i],arrays,count)
        @assert z==ref[i]
        push!(times[i],t)
    end
    sort!(times[2])[6]/sort!(times[1])[6]
end
function test(T)
    rng=Xoshiro(181)
    groups=(16:127, [1025:1056;1279;1280;1281;1535;1536;1537;2047;2048;2049:2080;4095;4096;4097;8192;16384;16385])
    for (k,ns) in enumerate(groups)
        for n in ns
            a=randn(rng,T,n)
            @assert bits(fixed_sum(a))==bits(plain_sum(a))
            b,y=measure((sum,fixed_sum),a,rng)
            println(T," ",k," ",n," ",y/b)
        end
        println(T," ",k," mix ",mixed(T,ns,rng))
    end
end
for T in (Float64,Float32)
    Base.invokelatest(sum,witness(T))
end
for T in (Float64,Float32)
    test(T)
end
