# Test each unique fit at five points before sending it to the checker.
# Compare exact Int64 results or the exception class. Keep all trials.
function trial(f, args...)
    try
        f(args...)
    catch e
        e isa OverflowError || rethrow()
        :OverflowError
    end
end

function challenge(index, line)
    op, fixed, side, rhs = split(line, '\t')
    @assert op in ("gcd","lcm") && side in ("0","1")
    f = op == "gcd" ? gcd : lcm
    c = parse(Int64, fixed)
    for x in (0, 1, -1, typemin(Int64), typemax(Int64))
        expected = rhs == "copy" ? x : rhs == "abs" ? abs(x) :
            rhs == "checked_abs" ? trial(Base.checked_abs, x) : parse(Int64, rhs)
        a, b = side == "0" ? (c, x) : (x, c)
        y = trial(f, a, b)
        println(join((index, op, a, b, expected, y, expected === y), '\t'))
    end
end

@assert VERSION == v"1.14.0-rc1"
for (index, line) in enumerate(eachline())
    challenge(index, line)
end
