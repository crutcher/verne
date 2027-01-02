a = Base.ImmutableDict(1 => 1, 1 => 1)
b = Base.ImmutableDict(1 => 1, 1 => 2)
println(isequal(b, a))
println(isequal(a, b))
