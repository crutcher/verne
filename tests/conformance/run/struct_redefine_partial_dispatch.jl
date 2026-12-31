# A constructor that may leave a field unset gives a redefinition a new type (#4015).
struct S
    x
end
f(x::S) = 1
f(x) = 0
struct S
    x
    S() = new()
end
println(f(S()))
