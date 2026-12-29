# Keep Base unchanged so that the two methods can be timed together.
module Candidate
using Base: @assume_effects, top_set_bit, _prevpow2, mul_with_overflow
function prevpow end
include("prevpow.jl")
end

function reference(a, x)
    p = Int128(1)
    while p * a <= x
        p *= a
    end
    p
end

# Try each power and both neighbors up to the greatest Int64.
function boundaries()
    count = 0
    for a in union(2:512, [Int64(1) << k for k in 2:62], [typemax(Int64)])
        p = Int128(1)
        while p <= typemax(Int64)
            for x in max(1,p-1):min(p+1,typemax(Int64))
                @assert Candidate.prevpow(a, Int64(x)) == reference(a, x)
                count += 1
            end
            p *= a
        end
    end
    println(count, " power and neighbor checks")
end
boundaries()

# Linux clock() counts process CPU microseconds. Report elapsed time too,
# since the scheduler can delay either batch on a shared machine.
cpu_us() = ccall(:clock, Clong, ())

function batches(f::F, label, calls) where F
    old, new = Base.prevpow, Candidate.prevpow
    expected = f(old)
    @assert expected == f(new)
    wall = zeros(9, 2)
    cpu = similar(wall)
    for j in axes(wall, 1)
        for i in (isodd(j) ? (1, 2) : (2, 1))
            before = cpu_us()
            t = @elapsed total = i == 1 ? f(old) : f(new)
            after = cpu_us()
            @assert total == expected && 0 <= before < after
            wall[j, i] = 1e9*t / calls
            cpu[j, i] = 1e3*(after - before) / calls
        end
    end
    median(m) = round.(sort(m, dims=1)[5,:], digits=2)
    println(label, " CPU ", median(cpu), " wall ", median(wall))
end

# Inputs are arrays to keep the arguments unknown at compile time.
Base.@noinline function many(f::F, pairs, n) where F
    acc = 0
    for _ in 1:n, (a, x) in pairs
        acc += f(a, x)
    end
    acc
end

function measure(label, pairs)
    old, new = Base.prevpow, Candidate.prevpow
    for (a, x) in pairs
        p = new(a, x)
        @assert p == reference(a, x)
        @assert 1 <= p <= x < Int128(p)*a && old(a, x) == p
    end
    n = cld(500_000, length(pairs))
    batches(label, length(pairs)*n) do f
        many(f, pairs, n)
    end
end

println("median ns per call [Base, proposal], Julia ", VERSION)
xs = [typemax(Int64) >> i for i = 0:62]
for a in (2, 3, 4, 5, 10, 257)
    measure("base $a", [(a, x) for x in xs])
end
measure("high target", [(3, typemax(Int64)-i) for i = 0:62])
measure("mixed", [(a, x) for a in 2:65 for x in xs])
measure("large bases", [(a, x) for a in xs[1:end-1] for x in xs])
measure("nine corrections", [(3, 3^39+i) for i = 0:62])

# Also compile calls with a literal base. Check the sum outside the timer.
Base.@noinline function literal(f::F, xs, n, ::Val{A}) where {F,A}
    acc = 0
    for _ in 1:n, x in xs
        acc += f(A, x)
    end
    acc
end

function measure_literal(xs, v)
    n = 8000
    batches(v, length(xs)*n) do f
        literal(f, xs, n, v)
    end
end
for a in (2, 3, 4, 8, 10)
    measure_literal(xs, Val(a))
end
