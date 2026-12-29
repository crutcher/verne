# A method whose argument's type is a parametric struct's wrapper, `k(p::P)` (#1236): the wrapper is its type
# name's own, so the wrapper rule keeps it (`gsettle::own_wrapper`), where Verne refused it. A local keyword
# function's methods have their closure type's wrapper as their callee type the same way (#1851). Calls that
# don't reach `k`'s method still dispatch as before.
struct P{T}
    x::T
end
k(p::P) = 5
k(x) = 6
f(x) = x
println(k(1))
println(f(2))
println(k("a"))
