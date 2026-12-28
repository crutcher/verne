# Random's first foreign call (`DSFMT.jl:59`, the constant `dsfmt_min_array_size`): the reference binding
# answers libdSFMT's `dsfmt_get_min_array_size` with `Int32(382)`, `DSFMT_N64` for the Mersenne exponent
# 19937. The library is named, as DSFMT.jl names it. The last line is `MersenneTwister.jl:14`'s assertion.
n = ccall((:dsfmt_get_min_array_size, :libdSFMT), Int32, ())
println(n)
println(typeof(n))
println(n == 382)
println(n <= 501 << 1)
