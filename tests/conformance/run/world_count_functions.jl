# A function's binding and its methods advance the world counter (#2876): a new function (its binding and
# its method), another method, a method redefined, a function with no method.
# World ages are kept up to a strictly increasing renaming (ADR 0010 case 0008), so each line prints whether
# the counter moved (`w1 < w2`) or stood still (`w1 == w2`), and not by how much. Not checked
# here, as the counts themselves aren't kept: that a new function advances it twice. One where only the
# binding or only the method advanced it would pass.
# `w1` and `w2` are bound first, so their own bindings aren't counted.
w1 = Base.get_world_counter()
w2 = Base.get_world_counter()
w1 = Base.get_world_counter()
f(x) = x
w2 = Base.get_world_counter(); println("new function, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
f(x, y) = x + y
w2 = Base.get_world_counter(); println("another method, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
f(x) = 2x
w2 = Base.get_world_counter(); println("redefined method, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
function h end
w2 = Base.get_world_counter(); println("function h end, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
println(f(1), " ", f(1, 2))
