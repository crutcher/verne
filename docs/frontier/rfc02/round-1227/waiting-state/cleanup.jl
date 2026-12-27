# One catch rewrites the inherited record. Suspend inside cleanup after
# moving the window. The other task can already see the empty slot.
try
    rethrow(:inner)
catch e
    println("file caught ", e)
finally
    append!(a, b)
    put!(pause_here, nothing)
    take!(resume_here)
    println("cleanup resumed with ", (m[8], isassigned(a, 2)))
end
payload
