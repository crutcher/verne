# The missing export exists in Julia. A starts with no implicit uses.
@assert Base.isexported(Base, :+)
const A = Module(:A, false, false)
import .A: + as operation
Core.eval(A, :(using Base))
import Base: + as operation
Core.eval(A, :(const (+) = 2))
println("A.+ is ", getglobal(A, :+), ", client keeps Base.+ ", operation === Base.:(+))
@assert getglobal(A, :+) == 2 && operation === Base.:(+)
let part = Base.lookup_binding_partition(Base.get_world_counter(), GlobalRef(@__MODULE__, :operation))
    source = getfield(getfield(part, :restriction), :globalref)
    @assert source.mod === Base && source.name === :+
end
