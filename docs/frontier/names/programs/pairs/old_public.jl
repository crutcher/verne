# An old task sees the live public flag but its own export flag.
module A end
f() = (Base.ispublic(A, :vx), Base.isexported(A, :vx))
w = Base.get_world_counter()
@eval A export vx
println(Base.invoke_in_world(w, f))
