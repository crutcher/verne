# `@__FILE__` and `@__DIR__` (#2355): the path of the file they are written in, and its directory, in
# the including file and in an included one (the directory with "/", as the expectation writes the
# folder `DIR/`). A function's body has the value of where it was written.
println(@__FILE__)
println(@__DIR__, "/")
include("sub/g.jl")
println(g())
println(@__FILE__() == @__FILE__)
