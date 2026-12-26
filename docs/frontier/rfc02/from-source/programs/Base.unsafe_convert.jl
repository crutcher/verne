# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0309 is one program asking for Base.unsafe_convert.
# which on the original calls selected essentials.jl:745.

# base/essentials.jl:745
unsafe_convert(::Type{Ptr{UInt8}}, s::String) = ccall(:jl_string_ptr, Ptr{UInt8}, (Any,), s)

# Calls
println(unsafe_convert(Ptr{UInt8}, "") == C_NULL)
println(unsafe_convert(Ptr{UInt8}, "a") == C_NULL)
println(unsafe_convert(Ptr{UInt8}, "é") == C_NULL)
println(unsafe_convert(Ptr{UInt8}, "ab cd") == C_NULL)
println(unsafe_convert(Ptr{UInt8}, "βγ") == C_NULL)
println(unsafe_convert(Ptr{UInt8}, "a\nb") == C_NULL)
