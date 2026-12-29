# Modules, exports and imports advance the world counter (#2876): a module's binding 1 (its standard names,
# such as `include`, are bound from world 0 on, as `jl_set_initial_const` binds them); an `export` that
# declares a name 1, once for the statement, as the exported flag is in the binding's partition, and again
# 0; `public` 0; an import 1, again 0; a `using` 1, again 0. `w` is bound first, so its own binding isn't
# counted.
w = Base.get_world_counter()
w = Base.get_world_counter()
module M2 end
println("module M2 end: ", Base.get_world_counter() - w); w = Base.get_world_counter()
baremodule B1 end
println("baremodule B1 end: ", Base.get_world_counter() - w); w = Base.get_world_counter()
module M1; export e1; const e1 = 1; end
println("module with an export and a const: ", Base.get_world_counter() - w); w = Base.get_world_counter()
module M3; x = 1; end
println("module with an assignment: ", Base.get_world_counter() - w); w = Base.get_world_counter()
export e2
println("export e2: ", Base.get_world_counter() - w); w = Base.get_world_counter()
export e2
println("export e2 again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
export e3, e4
println("export e3, e4: ", Base.get_world_counter() - w); w = Base.get_world_counter()
export e4, e5
println("export e4, e5: ", Base.get_world_counter() - w); w = Base.get_world_counter()
public p1
println("public p1: ", Base.get_world_counter() - w); w = Base.get_world_counter()
import Base.Meta
println("import Base.Meta: ", Base.get_world_counter() - w); w = Base.get_world_counter()
import Base.Meta
println("import Base.Meta again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
import .M1: e1
println("import .M1: e1: ", Base.get_world_counter() - w); w = Base.get_world_counter()
using .M2
println("using .M2: ", Base.get_world_counter() - w); w = Base.get_world_counter()
using .M2
println("using .M2 again: ", Base.get_world_counter() - w); w = Base.get_world_counter()
module Outer; module Inner; export z; z = 1; end; end
w = Base.get_world_counter()
using .Outer.Inner
println("using .Outer.Inner: ", Base.get_world_counter() - w); w = Base.get_world_counter()
println(e1, " ", z, " ", M3.x)
