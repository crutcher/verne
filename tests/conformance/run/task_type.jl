# `Core.Task` (#3023): the type `jl_init_types` makes, mutable, with rc2's 28 fields and their types.
# `next`'s type is a `Union{Task, Nothing}` made before unions were sorted: it prints so, and isn't `===`
# the sorted one, though each is a subtype of the other. No task is made here.
println(Task)
println(Core.Task === Task, " ", Base.Task === Task)
println(fieldtype(Task, :next), " ", fieldtype(Task, :queue), " ", fieldtype(Task, :_state), " ", fieldtype(Task, :sticky))
println(fieldtype(Task, :priority), " ", fieldtype(Task, :rngState0), " ", fieldtype(Task, :metrics_enabled))
println(fieldtype(Task, :finished_at), " ", fieldtype(Task, :invoked), " ", fieldtype(Task, 10), " ", fieldtype(Task, 28))
println(Task <: Any, " ", Task <: Function, " ", Union{Nothing, Task})
println(typeof(Task), " ", Task isa Type{Task}, " ", Task === Task)
t = fieldtype(Task, :next)
println(t === Union{Nothing, Task}, " ", t <: Union{Nothing, Task}, " ", Union{Nothing, Task} <: t)
println(Nothing <: t, " ", Task <: t, " ", Int <: t, " ", typeof(t))
try
    fieldtype(Task, :nope)
catch e
    println(typeof(e))
end
try
    fieldtype(Task, 29)
catch e
    println(typeof(e))
end
