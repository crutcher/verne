# `first(itr)` calls `iterate(itr)` each time, so an iterator that changes itself gives its next element
# (`base/abstractarray.jl:474`).
mutable struct TicketDispenser
    next::Int
end

function Base.iterate(dispenser::TicketDispenser)
    ticket = dispenser.next
    dispenser.next += 1
    (ticket, nothing)
end
Base.iterate(::TicketDispenser, ::Nothing) = nothing

dispenser = TicketDispenser(12)
println(first(dispenser))
println(first(dispenser))
println(dispenser.next)
