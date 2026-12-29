# A call through a module's `include` value (#2355): rc1 runs `include(m, path)`; Verne serves only a
# top-level `include(path)` so far, and refuses a call through the value (R5). The program includes
# itself once.
# Lifted by: #2355
println(1)
if !isdefined(Main, :again)
    global again = true
    f = include
    f("include_call.jl")
end
