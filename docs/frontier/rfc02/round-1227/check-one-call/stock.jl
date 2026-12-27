# Charge the square of the balance after each of three changes.
# The new balance becomes the starting value for the next call.
function stockload(a::Int64, b::Int64, c::Int64)
    stock = LAST[]
    cost = 0
    for change in (a, b, c)
        stock = stock + change
        cost = cost + stock * stock
    end
    LAST[] = stock
    return cost
end

(stockload, (5, -7, 3))
