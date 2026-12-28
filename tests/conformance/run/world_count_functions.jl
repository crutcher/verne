# A function's binding and its methods advance the world counter (#2876): a new function 2 (its binding
# and its method), another method 1, a method redefined 1.
# `w` is bound first, so its own binding isn't counted.
w = Base.get_world_counter()
w = Base.get_world_counter()
f(x) = x
println("new function: ", Base.get_world_counter() - w); w = Base.get_world_counter()
f(x, y) = x + y
println("another method: ", Base.get_world_counter() - w); w = Base.get_world_counter()
f(x) = 2x
println("redefined method: ", Base.get_world_counter() - w); w = Base.get_world_counter()
function h end
println("function h end: ", Base.get_world_counter() - w); w = Base.get_world_counter()
println(f(1), " ", f(1, 2))
