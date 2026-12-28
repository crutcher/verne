# `using` and `import` of Base's submodules (#2845, layer 2): each path reaches the module Verne makes, and
# a name read through it is the one rc1 binds there.
using Base.GMP
println(GMP, " ", BigInt === Base.BigInt)
using Base.MPFR, Base.Iterators
println(BigFloat, " ", Iterators)
using Base.Iterators: first
println(first((5, 6)))
import Base.Iterators: length as len
println(len((1, 2, 3)), " ", len === length)
import Base.Ryu
println(Ryu, " ", parentmodule(Ryu))
using Base: Order
using .Order
println(Order, " ", isdefined(Main, :Order))
import Base.Libc.Libdl
println(Libdl === Base.BinaryPlatforms.Libdl)
