# Called only for tickets on the original word interface. This adapter
# binds a function, never its argument values, into the forwarding method.
include("picking.jl")
const subject = Picking.ticket(parse(Int, ENV["TICKET"]))
const selected_callee = subject.f
const inputs = [Symbol("a", i) for i in eachindex(subject.args)]
@eval forward($(inputs...)) = selected_callee($(inputs...))
(forward, tuple(subject.args...))
