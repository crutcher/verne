# A method's type parameter is bound from the argument also when the function was handed on as a value
# (manual, Methods, "Parametric Methods").
struct Marker end
is_marker(::Bool) = false
is_marker(x::T) where T = T === Marker
search(f, xs) = findfirst(f, xs)

println(search(is_marker, (false, 1, Marker())))
println(search(is_marker, (false, 1)))
