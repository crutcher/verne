# Load the exporter first, then replace the helper for this process only.
# The line padding in original.jl keeps the tag source address.
include(ARGS[1])
Base.include_string(Base, read(ARGS[2], String), "intfuncs.jl")
println(which(Base._gcd, (Int64,Int64)))
println(length(only(code_lowered(Base._gcd, Tuple{Int64, Int64})).code))
Export.main(ARGS[3:end]...)
