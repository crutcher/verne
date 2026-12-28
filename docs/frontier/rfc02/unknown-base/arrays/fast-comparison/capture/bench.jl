# Install the replacement, test it against a plain loop, and with "times" measure it.
#     julia -O2 --startup-file=no --threads=1 -C native bench.jl native OUT [times]        and again with x86-64
using Random
include("install.jl")

# The definition's order as a plain loop, for the tests only.
function slow(a, i=1, j=length(a))
    i > j && return 0.0
    if j-i >= 1024
        k = (i+j) >>> 1
        return slow(a,i,k) + slow(a,k+1,j)
    end
    x = @inbounds a[i]
    @inbounds for k in i+1:j
        x += a[k]
    end
    x
end

packed(a) = Base.@noinline sum(a)
ordered(a) = Base.@noinline Direct.fallback(a)
route(a,t) = bounded(a) && length(a) <= 4294967296 ? decide(length(a),packed(a),t) : 0

function test(f)
    rng = Xoshiro(114)
    weird = [0.,-0.,Inf,-Inf,NaN, reinterpret(Float64,0x7ff0000000000001),
             nextfloat(0.),-nextfloat(0.),floatmin(),floatmax(),-floatmax(),
             -16.,prevfloat(16.),16.,nextfloat(-16.),-2.,prevfloat(2.),2.,0x1p-25,-0x1p-25]
    a = Direct.sample() .* 0x1p-54
    @assert bounded(a) && slow(a) == ordered(a) == 0.0 && packed(a) == 0x1p-54
    @assert route(a,0.) == 0 && !f(a,0.) && route(a,-1.) == 1 && route(a,1.) == 2
    println("witness t=0 packed=",packed(a)," ordered=",ordered(a)," checked=",f(a,0.))
    calls = 0
    for n in [0:2050; 3071; 4095; 4096; 4097; 65537; 1048576; 1048577]
        v = 2 .* rand(rng,n) .- 1
        for j in 1:4
            if j == 2 && n > 0
                v[rand(rng,1:n)] = rand(rng,weird)
            elseif j == 3
                rand!(rng, reinterpret(UInt64,v))
            elseif j == 4
                rand!(rng,v,weird)
            end
            before = copy(reinterpret(UInt64,v))
            @assert bounded(v) == all(x -> abs(x)<16,v)
            y = slow(v)
            @assert isequal(y,ordered(v))
            for t in (y,prevfloat(y),nextfloat(y),rand(rng,weird),rand(rng),-1.,0.,1.)
                @assert f(v,t) == (y>t)
                calls += 1
            end
            @assert before == reinterpret(UInt64,v)
        end
    end
    for n in (0,4096,4097,1048576,1048577,4294967296)
        r = n <= 4096 ? 0x1p-25 : n <= 1048576 ? 0x1p-17 : 0x1p-5
        for x in [weird; -r; r; prevfloat(-r); nextfloat(r)], t in weird
            d = x-t
            k = isfinite(t) && isfinite(d) ? (d > r ? 1 : d < -r ? 2 : 0) : 0
            @assert decide(n,x,t) == k
        end
    end
    println(calls, " Boolean comparisons and unchanged inputs")
    for n in (1024,16384), shape in (:uniform,:normal,:close,:zeros)
        misses = rejects = wrong = 0
        for i in 1:512
            a = shape === :normal ? randn(rng,n) : shape === :zeros ? zeros(n) : 2 .* rand(rng,n) .- 1
            y = ordered(a)
            n == 16384 && @assert isequal(rival(a),y)
            t = shape in (:close,:zeros) ? y : randn(rng)*sqrt(n)
            rejects += !bounded(a)
            misses += route(a,t) == 0
            wrong += (packed(a)>t) != (y>t)
            @assert f(a,t) == (y>t)
        end
        println(n," ",shape," /512 outside=",rejects," fallback=",misses," raw disagreements=",wrong)
    end
end

# A rival for 16,384 numbers: the ordered sum with eight blocks side by side. Tested, not proved.
@inline step8(v,a,k) = ntuple(j -> v[j] + @inbounds(a[k+(j-1)*1024]), Val(8))
@inline function eight(a,b)
    v = ntuple(j -> @inbounds(a[b+1+(j-1)*1024]), Val(8))
    @inbounds for i in 2:1024
        v = step8(v,a,b+i)
    end
    ((v[1]+v[2])+(v[3]+v[4])) + ((v[5]+v[6])+(v[7]+v[8]))
end
@noinline function rival(a)
    @assert length(a) == 16384
    eight(a,0) + eight(a,8192)
end

# The time of this thread alone. The other clock runs on while other processes have the core.
@inline function thread_ns()
    ts = Ref{NTuple{2,Int64}}()
    ccall(:clock_gettime,Cint,(Cint,Ref{NTuple{2,Int64}}),3,ts) == 0 || error("thread clock")
    ts[][1]*1_000_000_000 + ts[][2]
end

# Include world and floating-mode checks in both gate timings.
# Keep the sums out of line and consume the result on every iteration.
function batch(f, a, t, reps, ::Val{mode}) where mode
    s = UInt64(0)
    begin_ns = time_ns()
    start = thread_ns()
    for i in 1:reps
        z = mode === :fast ? reinterpret(UInt64,packed(a)) :
            mode === :slow ? reinterpret(UInt64,ordered(a)) :
            mode === :rival ? reinterpret(UInt64,rival(a)) :
            mode === :scan ? UInt64(bounded(a)) : UInt64(f(a,t))
        s += z
    end
    cost = thread_ns()-start
    wall = time_ns()-begin_ns
    (cost/(reps*length(a)),wall/(reps*length(a)),s)
end
function times(f)
    rng = Xoshiro(18)
    println("median ns/element over 9 batches, n ordered sum scan checked close [rival] ordered/checked")
    for n in (1024, 16384, 2^24)
        a = rand(rng,n)
        y = ordered(a)
        @assert f(a,0.) && !f(a,y) && route(a,0.) == 1 && route(a,y) == 0
        cases = [(0.,Val(:slow)), (0.,Val(:fast)), (0.,Val(:scan)), (0.,Val(:gate)), (y,Val(:gate))]
        if n == 16384
            @assert rival(a) == y
            @assert (@allocated rival(a)) == 0
            push!(cases,(0.,Val(:rival)))
        end
        reps = max(1, 2^21 ÷ n)
        expected = [batch(f,a,t,reps,m)[3] for (t,m) in cases]
        samples = [[Float64[] for _ in cases] for _ in 1:2]
        for j in 1:9, k in randperm(rng,length(cases))
            t,m = cases[k]
            measurement = batch(f,a,t,reps,m)
            @assert measurement[3] == expected[k]
            for i in 1:2
                push!(samples[i][k],measurement[i])
            end
        end
        for (i,clock) in enumerate(("thread","wall"))
            med = [sort!(v)[5] for v in samples[i]]
            println(clock, " ", n, " ", join(round.([med;med[1]/med[4]];digits=4), " "))
        end
    end
end

function bench(f,dir,cpu,measure)
    adapter = site(f,cpu)
    a = ones(512)
    @assert f(a,0.) && !f(a,512.)
    @assert (@allocated f(a,0.)) == (@allocated f(a,512.)) == 0
    println("direct gate call confirmed, zero bytes allocated for both outcomes")
    test(f)
    measure && times(f)
    @assert f.entry == audit(dir,cpu) && f.world == Base.get_world_counter()
    @assert site(f,cpu) == adapter
    println("same world and installed code after tests")
end

# Install at top level before compiling a consumer of the two reductions.
if abspath(PROGRAM_FILE) == @__FILE__
    bench(install(ARGS[2], ARGS[1]), ARGS[2], ARGS[1], length(ARGS) == 3 && ARGS[3] == "times")
end
