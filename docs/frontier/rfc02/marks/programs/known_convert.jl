# crutcher/verne#2890: `T[x]` calls the program's `convert`.
struct Celsius; t::Float64; end
const SEEN = Ref(0)
Base.convert(::Type{Float64}, c::Celsius) = (SEEN[] += 1; c.t)
f(c) = (Float64[c]; SEEN[])
println(f(Celsius(1.0)))
