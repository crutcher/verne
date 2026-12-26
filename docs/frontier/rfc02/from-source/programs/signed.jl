# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0326 is one program asking for signed.
# which on the original calls selected int.jl:74, int.jl:75, int.jl:76, int.jl:77, int.jl:78.

# base/int.jl:74-78
signed(::Type{UInt8}) = Int8
signed(::Type{UInt16}) = Int16
signed(::Type{UInt32}) = Int32
signed(::Type{UInt64}) = Int64
signed(::Type{UInt128}) = Int128

# Calls
println(signed(UInt8))
println(signed(UInt16))
println(signed(UInt32))
println(signed(UInt64))
println(signed(UInt128))
