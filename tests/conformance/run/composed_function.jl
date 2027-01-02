# `∘` and `ComposedFunction` from Base's own text (#4641): calls, nesting, fields, identity, types and printing.
inc(x) = x + 1
println((inc ∘ abs)(-3))
println((inc ∘ inc ∘ inc)(0))
println(∘(inc)(1), " ", ∘(inc, abs)(-2), " ", ∘(inc, inc, abs)(-2))
c = sqrt ∘ abs
println(c.outer, " ", c.inner)
println(c === sqrt ∘ abs, " ", c === abs ∘ sqrt, " ", c isa Base.ComposedFunction)
println(typeof(inc ∘ abs) === Base.ComposedFunction{typeof(inc), typeof(abs)})
println(Base.ComposedFunction{typeof(inc), typeof(abs)}(inc, abs)(-5))
println(sin ∘ cos)
println(sin ∘ (cos ∘ tan))
println((sin ∘ cos) ∘ tan)
println(!iseven)
println((!iseven)(3), " ", (!iseven)(4))
println(!iseven ∘ inc)
println((!iseven, 1), " ", string(!iseven), " ", "$(sin ∘ cos)")
println(!(!iseven) === iseven)
add(a, b) = a + b
println((inc ∘ add)(1, 2))
struct K{T}
    k::T
end
(k::K)(x) = k.k * x
println((K(2) ∘ inc)(3), " ", (inc ∘ K(2))(3))
println(K(2) ∘ K(1.5))
