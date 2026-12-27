function count_digits(n)
    k = 0
    i = 0
    while i < n
        if isdigit('7')
            k = k + 1
        end
        i = i + 1
    end
    return k
end
println(count_digits(200000))
