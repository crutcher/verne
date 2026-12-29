# Each split gives one pair on the boundary and one just below.
zero_pairs(w) = (w - 2) * big(2)^(w - 1) + 1
function boundary()
    for i in 1:63
        a = Int64(1) << i
        r = 1:a:1
        b = Int64(1) << (64 - i)
        s = 1:b:1
        @assert checkbounds(Bool, r, s)
        error = try
            r[s]
            nothing
        catch e
            e
        end
        @assert error isa ArgumentError && error.msg == "step cannot be zero"
        c = Int64(1) << (63 - i)
        q = r[1:c:1]
        @assert length(q) == 1 && first(q) == 1 && step(q) == typemin(Int64)
    end
    println("63 failures at 64 low zeros, 63 singletons at 63")
    for w in 2:12
        n = 1 << w
        observed = 0
        for a in 1:n-1, b in 1:n-1
            observed += iszero((a*b) % n)
        end
        @assert observed == zero_pairs(w)
    end
    println("Count checked at widths 2 through 12. Formula at 64 gives ", zero_pairs(64))
end
boundary()
