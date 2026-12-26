# A name `export` declared can't be declared `public` (#2354): rc1's `jl_module_public` error, naming the
# module by its own name.
export a
println(1)
public a
println(2)
