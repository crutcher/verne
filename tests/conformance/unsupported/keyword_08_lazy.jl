# An explicit keyword skips the side effect of its default.
# Lifted by: #1851
function default_value()
    println("default")
    return 7
end
pick(; x = default_value()) = x
println(pick(x = 2))
println(pick())
