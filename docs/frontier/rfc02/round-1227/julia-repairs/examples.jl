# Direct checks for the reported examples, two orders and both public forms.
module Examples
for (a, x) in ((Int8(7), Int8(127)), (Int8(17), 18), (Int8(2), Int8(65)),
               (UInt8(2), UInt8(129)))
    @assert try
        nextpow(a, x)
        false
    catch err
        err isa OverflowError
    end
    println("nextpow(", a, ", ", x, ") raised OverflowError")
end
m = typemin(Int64)
for (op, xs, expected) in ((lcm, (Int64(0), m, Int64(1)), Int64(0)),
                           (gcd, (Int64(1), m, Int64(0)), Int64(1)))
    for args in (xs, reverse(xs))
        @assert op(args...) === op(collect(args)) === expected
    end
    println(op, xs, " = ", expected, " in both orders and calling forms")
end
end
