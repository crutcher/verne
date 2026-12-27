# Run actual flat calls. An exception counts only under its own name.
function observe(f, args...)
    try
        f(args...)
    catch e
        e isa OverflowError && return :OverflowError
        e isa InexactError && return :InexactError
        rethrow()
    end
end

function positions(f, k, a, b)
    (observe(f, k, a, b), observe(f, a, k, b), observe(f, a, b, k))
end

# Independent 8-bit oracle. Find the greatest common divisor by trial division
# on positive magnitudes using machine Int. Include the all-zero case.
function exact(f, a, b)
    x, y = abs(Int(a)), abs(Int(b))
    d = 0
    for c in 1:max(x,y)
        if x % c == 0 && y % c == 0
            d = c
        end
    end
    f === gcd ? d : iszero(d) ? 0 : div(x*y, d)
end

function exhaust(f, k::Int8)
    failures = zeros(Int, 3)
    total = 0
    minimum = nothing
    for a in typemin(Int8):typemax(Int8), b in typemin(Int8):typemax(Int8)
        total += 1
        d = exact(f, a, b)
        pred = d > 127 ? :OverflowError : k
        got = positions(f, k, a, b)
        @assert got === (pred, k, k) (f,k,a,b,d,got)
        failures .+= got .!== (k, k, k)
        if got[1] !== k
            score = (max(abs(Int(a)),abs(Int(b))),abs(Int(a))+abs(Int(b)),Int(a),Int(b))
            if isnothing(minimum) || score < minimum
                minimum = score
            end
        end
    end
    @assert total == 65536
    println("grid\t", f, "\t", join(failures, ','), "\t", minimum)
end

# A second perturbation keeps the mathematical value fixed. Record value
# agreement here, since the result type can legitimately change.
function mixed(f, k, S, T)
    u = S(k)
    for b in (typemin(T), -typemax(T), zero(T))
        for (order, args) in enumerate(((u,b), (b,u)))
            y = observe(f, args...)
            println(join(("mix", f, S, T, b, order, y isa Integer && y == k ? "ok" : y), '\t'))
        end
    end
end

function probe()
    types = (Int8, Int16, Int32, Int64, Int128)
    seen = Set{Tuple{Symbol,Int}}()
    for input in eachline()
        name, value, width, line, aa, bb = split(input, '\t')
        @assert name in ("gcd", "lcm")
        f = name == "gcd" ? gcd : lcm
        T = only(x for x in types if 8sizeof(x) == parse(Int, width))
        k, a, b = parse.(T, (value, aa, bb))
        answers = positions(f, k, a, b)
        @assert all(x -> x === k || x === :OverflowError, answers)
        println(join(("seed", f, T, line, a, b, answers...), '\t'))
        push!(seen, (Symbol(name),Int(k)))
    end
    for (name, k) in sort!(collect(seen))
        f = name === :gcd ? gcd : lcm
        exhaust(f, Int8(k))
        for S in (UInt8, UInt16, UInt32, UInt64, UInt128), T in types
            mixed(f, k, S, T)
        end
    end
end
@assert VERSION == v"1.14.0-rc1"
probe()
