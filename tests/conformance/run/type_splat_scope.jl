# A splat beside a type's name that a local hides: a signature reads both where the method is defined
# (#2787, #3351).
T = Int
ts = (Int, Int)
let T = Bool, ts = (Char, Float64)
    f(x::Tuple{T, ts...}) = "local"
    f(x::Tuple{ts..., T}) = "tail"
    f(x) = "other"
    println(f((true, 'a', 1.0)), " ", f(('a', 1.0, false)), " ", f((1, 1, 1)))
    T = String
    ts = ()
    println(f((true, 'a', 1.0)))
end
f(x::Tuple{T, ts...}) = "global"
f(x) = "none"
println(f((1, 2, 3)), " ", f((true, 'a', 1.0)))
