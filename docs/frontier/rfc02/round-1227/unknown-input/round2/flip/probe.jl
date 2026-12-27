include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
include("flip.jl")
Export.one(joinpath(@__DIR__, "flip.jl"), "flip()", "Flip")
println("Lamp after single-call export = ", lamp[])
@assert !lamp[]
# Observe the same two executions through the API used by one.
p = Export.Program(flip)
Export.try_out!(p)
Export.settle!([p])
println("Reason for rejecting the program = ", repr(p.why))
println("Diagnostic on this pair = ", repr(p.note))
println("Lamp after the pair = ", lamp[])
@assert !lamp[]
@assert isempty(p.why)
@assert p.note == "the toy answers true, and rc1 answers false"
pair = (flip(), flip())
println("Native from false, then once more = ", pair)
@assert pair == (true, false)
