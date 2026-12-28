# The reductions with a seed, and a predicate whose cost depends on the word: two calls for a negative one, and more for the others.
seed_sum(f,z,a) = sum(f,a;init=z)
seed_max(f,z,a) = maximum(f,a;init=z)
seed_reduce(f,op,z,a) = mapreduce(f,op,a;init=z)
short(x::Int64) = x < 0 || isone(x)
