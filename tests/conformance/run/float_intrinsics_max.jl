# `max_float` and `min_float`, the intrinsics: a NaN is the answer if either is one, and -0.0 is below 0.0 (#4424).
for (x, y) in ((1.0, 2.5), (2.5, 1.0), (0.0, -0.0), (-0.0, 0.0), (NaN, 1.0), (1.0, NaN), (Inf, -Inf))
    println(Core.Intrinsics.max_float(x, y), " ", Core.Intrinsics.min_float(x, y))
end
