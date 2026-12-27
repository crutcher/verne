# A local binder may be renamed without changing keyword dispatch. The
# right side of the first let binding still sees the surrounding scope.
module BindingsCheck
control(x::(let U=Int; U end)=1; k::T) where T = (x, k, T)
shadow(x::(let T=Int; T end)=1; k::T) where T = (x, k, T)
outer(x::(let T=T; T end); k::T) where T = (x, k, T)
nested(x::(Vector{T} where T)=[1]; k::T) where T = (x, k, T)
@generated function generated(x::(let T=Int; T end)=1; k::T) where T
    return :((x, k, $T))
end
for k in (1, 2.0, :a)
    expected = (1, k, typeof(k))
    @assert control(; k) === shadow(; k) === generated(; k) === expected
    @assert shadow(1; k) === expected
    @assert nested(; k) == ([1], k, typeof(k))
end
@assert outer(1; k=2) === (1, 2, Int)
@assert try
    outer(1; k=2.0)
    false
catch err
    err isa TypeError
end
println("Keyword binding checks passed")
end
