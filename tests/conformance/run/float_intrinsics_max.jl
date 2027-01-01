# `max_float` and `min_float`, the intrinsics: a NaN is the answer if either is one, and -0.0 is below 0.0 (#4424).
for (x, y) in ((1.0, 2.5), (2.5, 1.0), (0.0, -0.0), (-0.0, 0.0), (Inf, -Inf))
    println(Core.Intrinsics.max_float(x, y), " ", Core.Intrinsics.min_float(x, y))
end
# The NaN's bits, as rc2's compiled code gives them, in a function that isn't inlined into top-level code, where the
# interpreter would answer, with other bits (docs/design/fidelity.md).
of(w) = Core.Intrinsics.bitcast(Float64, w)
bits(x) = Core.Intrinsics.bitcast(UInt64, x)
function both(xs, ys)
    for x in xs
        for y in ys
            hi = Core.Intrinsics.max_float(x, y)
            lo = Core.Intrinsics.min_float(x, y)
            println(bits(x), " ", bits(y), ": ", bits(hi), " ", bits(lo))
        end
    end
end
nans = (of(0x7ff8000000000000), of(0xfff8000000000456), of(0x7ff0000000000123), of(0xfff4000000000001))
others = (1.0, -1.0, 0.0, -0.0, Inf, -Inf)
both(nans, others)
both(others, nans)
both(nans, nans)
