# Include an actual Base call in every round of the sum loop.
function s(n)
    total = 0
    while n > 0
        total += Base.top_set_bit(n)
        n -= 1
    end
    total
end
t001() = s(3)
