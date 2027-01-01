# `P(x) = new{typeof(x)}(x)` inside a struct with parameters: a constructor of the type without them
# (#1704).
struct Q{T}
    x::T
    Q(x) = new{typeof(x)}(x)
end
println(Q(1)); println(Q(2.5)); println(Q("a"))
