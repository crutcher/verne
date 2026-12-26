# `using` inside a function is a syntax error from lowering's validation (#2354).
println(1)
function f()
    using Base
end
println(2)
