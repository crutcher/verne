# One warmed process per optimisation level. Each input line is a method
# name and a count. Write elapsed nanoseconds and the wrapping checksum.
using InteractiveUtils
using Base: blackbox

# Keep one uninlined boundary around each normal call. The result barrier
# matters for firstindex, which is always 1 even with an unknown length.
@noinline invoke1(f::F, x) where F = blackbox(f(x))
@noinline invoke2(f::F, x, y) where F = blackbox(f(x, y))
@noinline invoke4(f::F, v, x, i, st) where F = blackbox(f(v, x, i, st))

include("caller.jl")
function sum16(n)
    r = 0
    while n > 0
        r += n
        n -= 1
    end
    r
end
@inline argument(::typeof(sum16), i, vs) = blackbox(16)

@inline argument(::typeof(s), i, vs) = 1 + (i & 15)
@inline argument(::Union{typeof(length),typeof(firstindex),typeof(eachindex),typeof(Base.axes1)}, i, vs) =
    @inbounds vs[1 + (i & 15)]
@inline argument(f, i, vs) = i
@inline word(x) = x % UInt64
@inline word(x::Base.OneTo) = word(last(x))

@noinline function batch(f::F, count, vs) where F
    total = zero(UInt64)
    for i in 1:count
        if f === Base.collect_to!
            v = @inbounds vs[1 + (i & 15)]
            x = invoke4(f, v, i, 1, 1) === v
        elseif f === (>)
            x = invoke2(f, i, i ⊻ 262144)
        elseif f === Base.midpoint || f === (*)
            x = invoke2(f, i, i + 262145)
        elseif f === (<)
            x = invoke2(f, UInt64(i), UInt64(i ⊻ 262144))
        else
            x = invoke1(f, argument(f, i, vs))
        end
        total += word(x)
    end
    total
end

function measure(f::F, count, vs) where F
    batch(f, 512, vs)
    t = time_ns()
    total = batch(f, count, vs)
    elapsed = time_ns() - t
    println(elapsed, ' ', total)
    flush(stdout)
end

function archive(f::F, vs, dir) where F
    file = f === (<) ? "lt" : f === (-) ? "neg" : f === (>) ? "gt" : f === (*) ? "mul" : string(nameof(f))
    types = if f === Base.collect_to!
        (invoke4, (F, Vector{Int}, Int, Int, Int))
    elseif f === Base.midpoint || f === (>) || f === (*)
        (invoke2, (F, Int, Int))
    elseif f === (<)
        (invoke2, (F, UInt64, UInt64))
    else
        (invoke1, (F, typeof(argument(f, 1, vs))))
    end
    open(joinpath(dir, file * ".asm"), "w") do io
        code_native(io, batch, (F, Int, typeof(vs)); debuginfo=:none)
        code_native(io, types...; debuginfo=:none)
    end
end

function main(dir)
    mkpath(dir)
    vs = [zeros(Int, n) for n in 0:15]
    funcs = (length, firstindex, eachindex, Base.midpoint, Base.top_set_bit, bswap, -, <, >, *,
             Base.axes1, Base.unchecked_oneto, Base.collect_to!, s, sum16)
    names = Dict(string(nameof(f)) => f for f in funcs)
    for f in funcs
        batch(f, 512, vs)
        archive(f, vs, dir)
    end
    println("ready")
    flush(stdout)
    for line in eachline(stdin)
        name, count = split(line)
        measure(names[name], parse(Int, count), vs)
    end
end

main(only(ARGS))
