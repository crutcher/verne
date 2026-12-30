# Modules, exports and imports advance the world counter (#2876): a module's binding (its standard names,
# such as `include`, are bound from world 0 on, as `jl_set_initial_const` binds them); an `export` that
# declares a name, as the exported flag is in the binding's partition, but not the same one again; not
# `public`; an import and a `using`, but not again.
# World ages are kept up to a strictly increasing renaming (ADR 0010 case 0008), so each line prints whether
# the counter moved (`w1 < w2`) or stood still (`w1 == w2`), and not by how much. Not checked
# here, as the counts themselves aren't kept: that an `export` of two names advances it once, that a
# module's standard names add nothing, and that what a module holds adds to its binding's step.
# `w1` and `w2` are bound first, so their own bindings aren't counted.
w1 = Base.get_world_counter()
w2 = Base.get_world_counter()
w1 = Base.get_world_counter()
module M2 end
w2 = Base.get_world_counter(); println("module M2 end, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
baremodule B1 end
w2 = Base.get_world_counter(); println("baremodule B1 end, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
module M1; export e1; const e1 = 1; end
w2 = Base.get_world_counter(); println("module with an export and a const, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
module M3; x = 1; end
w2 = Base.get_world_counter(); println("module with an assignment, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
export e2
w2 = Base.get_world_counter(); println("export e2, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
export e2
w2 = Base.get_world_counter(); println("export e2 again, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
export e3, e4
w2 = Base.get_world_counter(); println("export e3, e4, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
export e4, e5
w2 = Base.get_world_counter(); println("export e4, e5, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
public p1
w2 = Base.get_world_counter(); println("public p1, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
import Base.Meta
w2 = Base.get_world_counter(); println("import Base.Meta, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
import Base.Meta
w2 = Base.get_world_counter(); println("import Base.Meta again, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
import .M1: e1
w2 = Base.get_world_counter(); println("import .M1: e1, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
using .M2
w2 = Base.get_world_counter(); println("using .M2, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
using .M2
w2 = Base.get_world_counter(); println("using .M2 again, w1 == w2: ", w1 == w2); w1 = Base.get_world_counter()
module Outer; module Inner; export z; z = 1; end; end
w1 = Base.get_world_counter()
using .Outer.Inner
w2 = Base.get_world_counter(); println("using .Outer.Inner, w1 < w2: ", w1 < w2); w1 = Base.get_world_counter()
println(e1, " ", z, " ", M3.x)
