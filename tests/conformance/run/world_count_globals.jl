# The world counter advances exactly when a binding's newest partition changes (#2876): a new binding,
# a changed kind, a constant whose value isn't egal, or a changed declared type. A write to the cell
# alone advances nothing. Each line reads the counter, then the next statement's change is counted.
# `w` is bound first, so its own binding isn't counted.
w = Base.get_world_counter()
w = Base.get_world_counter()
const c = 1
println("new const: ", Base.get_world_counter() - w); w = Base.get_world_counter()
const c = 1
println("same const: ", Base.get_world_counter() - w); w = Base.get_world_counter()
const c = 2
println("changed const: ", Base.get_world_counter() - w); w = Base.get_world_counter()
global g
println("global g: ", Base.get_world_counter() - w); w = Base.get_world_counter()
global g
println("global g again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
g = 1
println("assigned after global g: ", Base.get_world_counter() - w); w = Base.get_world_counter()
x = 1
println("first assignment: ", Base.get_world_counter() - w); w = Base.get_world_counter()
x = 2
println("later assignment: ", Base.get_world_counter() - w); w = Base.get_world_counter()
global t::Int
println("global t::Int: ", Base.get_world_counter() - w); w = Base.get_world_counter()
global t::Int
println("global t::Int again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
t = 3
println("assigned after global t::Int: ", Base.get_world_counter() - w); w = Base.get_world_counter()
global u::Int = 1
println("global u::Int = 1: ", Base.get_world_counter() - w); w = Base.get_world_counter()
println(typeof(w))
