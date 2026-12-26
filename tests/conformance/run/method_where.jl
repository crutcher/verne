# A method with a static parameter, `where T` (#1235 desugars it, #1519 lowers it, #1236 defines and
# calls it): its signature `Tuple{typeof(first_of), Tuple{T, T}} where T`.
println(1)
first_of(t::Tuple{T, T}) where T = t[1]
println(first_of((2, 3)))
