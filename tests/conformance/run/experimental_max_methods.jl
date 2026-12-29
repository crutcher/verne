# `Base.Experimental.@max_methods n` (#3267): a module's inference setting, REPL's second statement. It
# changes nothing a program computes; its value is `nothing`, for an `n` from 1 to 4.
Base.Experimental.@max_methods 1
println(1)
module M
Base.Experimental.@max_methods 3
f(x) = x + 1
end
println(M.f(1))
function g(x)
    Base.Experimental.@max_methods 2
    x * 2
end
println(g(2))
h() = Base.Experimental.@max_methods 4
println(h())
println(Base.Experimental.@max_methods 2)
x = (Base.Experimental.@max_methods 1)
println(x === nothing)
