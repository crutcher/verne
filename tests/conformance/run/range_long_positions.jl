# Positions in a range whose length is no `Int64` (#2631, #4068): `k - 1 < length` as unsigned words, as Julia's
# `checkindex` asks it. Only the range over all of `Int64`, of length 0, has none.
hi = typemax(Int)
lo = typemin(Int)

function at(r, i)
    try
        println(r[i])
    catch e
        println(e)
    end
end

function at2(r, i, j)
    try
        println(r[i, j])
    catch e
        println(e)
    end
end

# A caught BoundsError has no value yet, so these calls only say that they throw. The last line has its text.
function at_throws(r, i)
    try
        println(r[i])
    catch
        println("throws")
    end
end

function at2_throws(r, i, j)
    try
        println(r[i, j])
    catch
        println("throws")
    end
end

at(0:hi, 1:1)
at(0:hi, 2:4)
at(0:hi, hi:hi)
at(-1:hi, 1:hi)
at(lo:-1, 2:3)
at(lo:0, 1:2)
at_throws(0:hi, 0:1)
at(0:hi, 2:1)
at_throws(lo:hi, 1:5)
at(lo:hi, 5:4)
at(1:5, 2:3)
at_throws(1:5, 4:6)
at_throws(1:5, 0:2)
at(1:5, 7:6)
# Positions past `typemax(Int)` wrap, and Julia looks at the ends only.
at(0:hi, lo:lo)
at(0:hi, lo:1)
at_throws(0:hi, lo:0)
at(-1:hi, lo:lo+1)
# An empty range from `typemin(Int)` has no last element.
at(lo:0, 1:0)
at(lo:lo+5, 1:0)
at(lo:lo+5, 2:1)
at(hi:hi, 2:1)
# With further positions of 1.
at2(0:hi, 1, 1)
at2(0:hi, hi, 1)
at2(0:hi, lastindex(0:hi), 1)
at2(-1:hi, lastindex(-1:hi), 1)
at2_throws(-1:hi, lastindex(-1:hi) + 1, 1)
at2_throws(0:hi, 0, 1)
at2_throws(lo:hi, 1, 1)
at2(1:3, 3, 1)
at2_throws(1:3, 3, 2)
at2_throws(1:3, 4, 1)
at2_throws(5:4, 1, 1)
(0:hi)[0:1]
