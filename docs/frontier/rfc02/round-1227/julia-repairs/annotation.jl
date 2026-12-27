# The original binding problem in a positional type annotation.
module Annotation
f(x::(let U=Int; U end)=1; k::T) where T = k
g(x::(let T=Int; T end)=1; k::T) where T = k
for fn in (f,g)
    try
        println(fn(k=1))
    catch e
        println(typeof(e), " ", e isa UndefVarError ? e.var : "")
    end
end
end
