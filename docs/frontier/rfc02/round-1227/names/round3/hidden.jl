# Start with empty provider lists, including on the client. A second
# real exporter turns the unknown into an apparent success in the image.
const A = Module(:A, false, false)
const P = Module(:P, false, false)
const Client = Module(:Client, false, false)
@assert all(m -> isempty(ccall(:jl_module_usings, Any, (Any,), m)), (A, P, Client))
Core.eval(Client, :(const P = $P))
Core.eval(P, :(const (+) = 1))
Core.eval(P, :(export +))
Core.eval(Client, :(const A = $A))
Core.eval(Client, :(import .A: + as operation))
Core.eval(A, :(using Base))
Core.eval(A, :(const P = $P))
Core.eval(A, :(using .P))
Core.eval(Client, :(import .P: + as operation))
Core.eval(A, :(const (+) = 2))
println("Two exporters, client reads ", Client.operation)
@assert Client.operation == 2
@assert getglobal(A, :Base) === Base && getglobal(A, :P) === P
let part = Base.lookup_binding_partition(Base.get_world_counter(), GlobalRef(Client, :operation))
    source = getfield(getfield(part, :restriction), :globalref)
    @assert source.mod === A && source.name === :+
end
