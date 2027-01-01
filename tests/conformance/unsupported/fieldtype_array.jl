# `fieldtype` of an array: Julia gives it `ref` and `size`, which Verne does not list (#4508).
# Lifted by: #2060
println(fieldtype(Vector{Int64}, :ref))
