# Base's C type aliases (`ctypes.jl`, `c.jl`; #2479), as they are on the reference platform: `Cchar` by the
# reference binding's `jl_is_char_signed`, `Clong` and `Culong` by its `jl_get_UNAME`.
println(Cint, " ", Cuint, " ", Clong, " ", Culong, " ", Csize_t, " ", Cssize_t)
println(Cchar, " ", Cuchar, " ", Cshort, " ", Cushort, " ", Cwchar_t, " ", Cptrdiff_t)
println(Clonglong, " ", Culonglong, " ", Cintmax_t, " ", Cuintmax_t, " ", Cfloat, " ", Cdouble, " ", Cvoid)
