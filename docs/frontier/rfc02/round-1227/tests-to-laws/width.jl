# Count the binary digits of a positive Int64. Nonpositive inputs give zero.
function width_positive(n::Int64)
    digits = 0
    while 0 < n
        digits += 1
        n = n >>> 1
    end
    digits
end

width_ok(n::Int64) = 0 <= width_positive(n) <= 63
