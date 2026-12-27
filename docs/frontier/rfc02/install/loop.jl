decrement(x) = x - 1

function chop3(x)
    i = 0
    while i < 3
        x = decrement(x)
        i += 1
    end
    x
end
