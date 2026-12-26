# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0325 is one program asking for unsigned.
# which on the original calls selected multinverses.jl:9, multinverses.jl:10, multinverses.jl:11, multinverses.jl:12, multinverses.jl:13.

# base/multinverses.jl:9-13
unsigned(::Type{Int8}) = UInt8
unsigned(::Type{Int16}) = UInt16
unsigned(::Type{Int32}) = UInt32
unsigned(::Type{Int64}) = UInt64
unsigned(::Type{Int128}) = UInt128

# Calls
println(unsigned(Int8))
println(unsigned(Int16))
println(unsigned(Int32))
println(unsigned(Int64))
println(unsigned(Int128))
