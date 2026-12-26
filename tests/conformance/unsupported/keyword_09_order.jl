# Keyword expressions run in call order even when the parameters are reversed.
# Lifted by: #1851
function mark(x)
    println(x)
    return x
end
combine(; a, b) = (a, b)
println(combine(b = mark(2), a = mark(1)))
