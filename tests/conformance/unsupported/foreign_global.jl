# A foreign global: `cglobal` lowers to `foreignglobal` (#2083), and eval refuses it by its name, since
# the reference binding binds no global yet (ADR 0010, #2475). Its answer is a `Ptr` (ADR 0010, case 0007:
# a handle the binding made), so it needs `Ptr` values (#3380) and the runtime's entries (#2485).
# Lifted by: #3380, #2485
println(1)
println(cglobal(:jl_options) isa Ptr)
