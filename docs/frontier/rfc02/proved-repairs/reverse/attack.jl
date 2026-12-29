# Exercise public reverse independently of the two symbolic call sites.
# Compute distances in unbounded integers. Inspect fields without relying
# on a machine-sized length, range equality, or enumeration of a long range.
function check_fields(r, a, s, c)
    @assert first(r) === a && step(r) === s && last(r) === c
end

function check_overflow(r)
    try
        reverse(r)
    catch e
        e isa OverflowError || rethrow()
        return
    end
    error("missing OverflowError for $r")
end

function sweep(T, values, historical)
    m = typemin(T)
    distance = -big(m)
    counts = zeros(Int, 3)
    for a in values, b in values
        d = big(a) - big(b)
        n = d < 0 ? 0 : d < distance ? 1 : 2
        counts[n+1] += 1
        c = n == 0 ? a + one(T) : n == 1 ? a : a + m
        r = a:m:b
        check_fields(r, a, m, c)
        if historical
            check_fields(reverse(r), c, m, n == 2 ? c + one(T) : c)
        elseif n == 2
            check_overflow(r)
        else
            check_fields(reverse(r), a, m, c)
        end
    end
    println(T, " minimum step, empty / singleton / pair = ", counts)
end

function attack(historical)
    sweep(Int8, Int8.(-128:127), historical)
    lo, hi = typemin(Int64), typemax(Int64)
    points = Int64[lo, lo + 1, lo + 2, -2, -1, 0, 1, 2, hi - 2, hi - 1, hi]
    sweep(Int64, points, historical)
    strides = Int64[lo + 1, lo + 2, -3, -2, -1, 1, 2, 3, hi - 1, hi]
    for a in points, b in points, s in strides
        r = a:s:b
        check_fields(reverse(r), last(r), -s, a)
    end
    println(length(points)^2 * length(strides), " ordinary Int64 reversals")
    if !historical
        check_overflow(0:typemin(Int8):-1000)
        check_overflow(typemax(UInt64):lo:UInt64(0))
        check_fields(reverse(UInt64(0):lo:UInt64(1)), UInt64(0), lo, UInt64(1))
    end
end

attack(length(ARGS) == 2)
