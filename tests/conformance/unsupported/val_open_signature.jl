# A method on `Val` itself, the open wrapper, beside one on a union of its instances (#2607): which is
# more specific is a comparison of two applicable methods, one open, that dispatch gives up on (R1580).
# Lifted by: #3021
println(0)
h(::Union{Val{'d'}, Val{'i'}}) = "int"
h(::Val) = "other"
println(h(Val('d')), " ", h(Val('s')))
