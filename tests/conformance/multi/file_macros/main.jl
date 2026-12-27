# `@__FILE__`, `@__DIR__` and `@__LINE__` (#2355): the path of the file they are written in, its
# directory, and the line, in the including file and in an included one (the directory with "/", as
# the expectation writes the folder `DIR/`). A function's body has the value of where it was written.
println(@__FILE__)
println(@__DIR__, "/")
println(@__LINE__)
include("sub/g.jl")
println(g())
println(@__FILE__() == @__FILE__)
println(h(), " ", @__LINE__() + 0, " ", typeof(@__LINE__))
x = (1,
    @__LINE__)
println(x)
