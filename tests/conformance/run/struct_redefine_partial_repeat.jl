# Repeating a definition with the same partially initializing constructor keeps its type (#4015).
struct S
    x
    S() = new()
end
old = S
struct S
    x
    S() = new()
end
println(old === S)
