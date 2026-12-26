# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0310 is one program asking for Base.cconvert.
# which on the original calls selected pointer.jl:58.

# base/pointer.jl:58
cconvert(::Type{Ptr{UInt8}}, s::AbstractString) = String(s)

# base/boot.jl:606
# In Main, String → Core.String.
Core.String(s::String) = s  # no constructor yet

# Calls
println(cconvert(Ptr{UInt8}, ""))
println(cconvert(Ptr{UInt8}, "a"))
println(cconvert(Ptr{UInt8}, "é"))
println(cconvert(Ptr{UInt8}, "ab cd"))
println(cconvert(Ptr{UInt8}, "βγ"))
println(cconvert(Ptr{UInt8}, "a\nb"))
