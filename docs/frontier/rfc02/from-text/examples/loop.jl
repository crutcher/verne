function total(n::Int)
    s = 0
    while 0 < n
        s += n
        n -= 1
    end
    s
end
if true && total(4) == 10
    println("ten")
end
