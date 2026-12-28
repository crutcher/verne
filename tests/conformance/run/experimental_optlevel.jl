# `Base.Experimental.@optlevel n` (#3251): a module's optimization level, which InteractiveUtils and REPL
# set first. It changes nothing a program computes; its value is `nothing`.
Base.Experimental.@optlevel 1
println(1)
module M
Base.Experimental.@optlevel 0
f(x) = x + 1
end
println(M.f(1))
function g(x)
    Base.Experimental.@optlevel 3
    x * 2
end
println(g(2))
h() = Base.Experimental.@optlevel 2
println(h())
println(Base.Experimental.@optlevel 2)
x = (Base.Experimental.@optlevel 1)
println(x === nothing)
