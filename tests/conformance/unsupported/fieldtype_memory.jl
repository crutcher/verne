# `fieldtype` of a `Memory`: Julia gives it `length` and `ptr`, which Verne does not list (#4508).
# Lifted by: #2060
println(try fieldtype(Memory{Int64}, 1); "a field" catch; "no field" end)
