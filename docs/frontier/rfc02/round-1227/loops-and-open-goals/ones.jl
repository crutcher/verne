# Count the set bits of a positive Int64 by clearing the lowest one.
function ones_positive(n::Int64)
    count = 0
    while 0 < n
        n = n & (n - 1)
        count += 1
    end
    count
end

ones_ok(n::Int64) = 0 <= ones_positive(n) <= 63
