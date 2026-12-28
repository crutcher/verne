# The ordered kernel against a plain loop in the same order.
#     julia -O2 --startup-file=no --threads=1 -C native probe.jl native        and again with x86-64
include("../../native-sum/capture/capture.jl")
include("direct.jl")
cpu = only(ARGS)
Direct.ordinary(cpu)

# Independent loop in the specified order, including the empty and
# singleton cases. The split uses one-based inclusive indices.
function reference(a, i, j)
    i > j && return 0.0
    if j - i >= 1024
        m = i + (j - i) ÷ 2
        return reference(a, i, m) + reference(a, m + 1, j)
    end
    x = a[i]
    for k in i+1:j
        x += a[k]
    end
    x
end

function exercise(world)
    # Test serial, packed-sensitive, exceptional and arbitrary words.
    # Equality below distinguishes both zeros and equates all NaNs.
    odd = [0.0, -0.0, Inf, -Inf, NaN, reinterpret(Float64, 0x7ff0000000000001),
           nextfloat(0.0), -floatmin(), floatmax(), -floatmax()]
    count = 0
    seed = 0xf7e5d49088f725a7
    for n in (0:1025..., 2047:2049..., 4095:4097...)
        a = Vector{Float64}(undef, n)
        for kind in 1:4
            for i in eachindex(a)
                seed = seed * 0x5851f42d4c957f2d + 1
                a[i] = kind == 1 ? Float64(seed >> 11) * 0x1p-52 - 1.0 :
                       kind == 2 ? -0.0 :
                       kind == 3 ? odd[1 + Int(seed % UInt(length(odd)))] :
                       reinterpret(Float64, seed)
            end
            old = copy(reinterpret(UInt64, a))
            expected = reference(a, 1, n)
            actual = Base.invoke_in_world(world, sum, a)
            @assert isequal(actual, expected)
            @assert reinterpret(UInt64, a) == old
            count += 1
        end
    end
    count
end

function origins()
    a = Direct.sample()
    args = (identity, Base.add_sum, a, 1, length(a), 1024)
    (Capture.installed(sum, (a,), (192, 224)).origin,
     Capture.installed(Base.mapreduce_impl, args, (240,)).origin)
end

let entries = origins(), world = Base.get_world_counter()
    count = exercise(world)
    @assert world == Base.get_world_counter()
    @assert entries == origins()
    Direct.audit(cpu, sum, identity, Direct.sample())
    println(cpu, " direct sum matched the independent loop on ", count, " vectors")
end
