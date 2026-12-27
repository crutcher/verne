# Use either method as an entry point. The exporter supplies the calls.
f(x) = x*x + 1

function triangular(n)
    total = 0
    while n > 0
        total += n
        n -= 1
    end
    total
end
