# A destructured parameter (#2079) of an anonymous function that names another of its names is a syntax
# error from lowering, after what runs before.
println(1)
g = ((a, a),) -> a
