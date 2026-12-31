# The world counter advances exactly when a binding's newest partition changes (#2876): a new binding,
# a changed kind, a constant whose value isn't egal, or a changed declared type. A write to the cell
# alone advances nothing. Each line reads the counter, then the next statement's change is seen.
# World ages are kept up to a strictly increasing renaming (ADR 0010 case 0008), so each line prints whether
# the counter moved (`w1 < w2`) or stood still (`w1 == w2`), and not by how much. Not checked
# here, as the counts themselves aren't kept: that `global u::Int = 1` advances it twice, and the others once.
# `w1` and `w2` are bound first, so their own bindings aren't counted.
w1 = Base.get_world_counter()
w2 = Base.get_world_counter()
w1 = Base.get_world_counter()
const c = 1
w2 = Base.get_world_counter(); println("new const, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
const c = 1
w2 = Base.get_world_counter(); println("same const, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
const c = 2
w2 = Base.get_world_counter(); println("changed const, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
global g
w2 = Base.get_world_counter(); println("global g, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
global g
w2 = Base.get_world_counter(); println("global g again, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
g = 1
w2 = Base.get_world_counter(); println("assigned after global g, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
x = 1
w2 = Base.get_world_counter(); println("first assignment, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
x = 2
w2 = Base.get_world_counter(); println("later assignment, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
global t::Int
w2 = Base.get_world_counter(); println("global t::Int, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
global t::Int
w2 = Base.get_world_counter(); println("global t::Int again, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
t = 3
w2 = Base.get_world_counter(); println("assigned after global t::Int, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
global u::Int = 1
w2 = Base.get_world_counter(); println("global u::Int = 1, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
println(typeof(w1))
