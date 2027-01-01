# `fieldtype` of an `Expr`'s second field: its type, `Vector{Any}`, is one that Verne does not list (#4508).
# Lifted by: #2060
println(try fieldtype(Expr, 2) === Vector{Any} catch; "no field" end)
