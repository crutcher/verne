# A `MethodError` whose argument is a type Main sees by name through `using` (#2844): its report writes the
# type bare, as rc1's `showerror` does, where before the `using` it would write `Main.A.S`.
module A
export S
struct S
    x
end
end
using .A
g(x::Int) = x
g(S(1))
