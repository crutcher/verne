# Each order starts in a fresh root. Use .D to name its own child.
function example(reverse_order)
    root = Module(:Root)
    Base.include_string(root, """
        baremodule D
            const Base = D
            const Y = 1
        end
        baremodule A end
        """, "setup.jl")
    a = Base.invokelatest(getglobal, root, :A)
    println("root and A editions  ", (Core.get_edition(root), Core.get_edition(a)))
    files = ((a, "using ..Base: Base as X", "one.jl"),
             (root, "using .D: D as Base", "two.jl"))
    for i in (reverse_order ? (2, 1) : (1, 2))
        Base.include_string(files[i]...)
    end
    Core.eval(a, :(isdefined(X, :Y)))
end
println(VERSION)
println((example(false), example(true)))
