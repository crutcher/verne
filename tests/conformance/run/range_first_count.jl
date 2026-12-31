# `first(r, m)` and `last(r, m)` count elements (#4068): a length that is no `Int64` is an `OverflowError`, not a count
# that wrapped, and so is an empty range that would start at `typemin(Int)`.
hi = typemax(Int)
lo = typemin(Int)

function firsts(r, m)
    try
        println(first(r, m))
    catch e
        println(e)
    end
end

function lasts(r, m)
    try
        println(last(r, m))
    catch e
        println(e)
    end
end

# A caught BoundsError has no value yet, so these calls only say that they throw. The last line has its text.
function last_throws(r, m)
    try
        println(last(r, m))
    catch
        println("throws")
    end
end

function both(r, m)
    firsts(r, m)
    lasts(r, m)
end

both(1:5, 2)
both(1:5, 0)
both(1:5, 9)
both(5:4, 3)
both(5:4, 0)
both(1:hi, 1)
firsts(1:hi, 0)
last_throws(1:hi, 0)
both(1:hi, hi)
both(2:hi, 0)
firsts(lo:-2, 0)
last_throws(lo:-2, 0)
both(lo:-2, 3)
both(lo:lo, 0)
both(lo:lo, 1)
both(hi:hi, 0)
both(hi:hi-1, 0)
both(lo+1:lo, 0)
both(0:hi, 1)
both(0:hi, 0)
both(-1:hi, 1)
both(lo:-1, 1)
both(lo:0, 5)
both(lo:hi, 5)
both(0:hi, -1)
last(1:hi, 0)
