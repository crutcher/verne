# `fieldtype` of `BigInt`: Julia gives it three fields, which Verne does not list (#4508).
# Lifted by: #836
println(try fieldtype(BigInt, 1); "a field" catch; "no field" end)
