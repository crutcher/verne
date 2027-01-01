# `fieldtype` of `TypeVar`: Julia gives it `name`, `lb` and `ub`, which Verne does not list (#4508).
# Lifted by: #2779
println(try fieldtype(TypeVar, :ub); "a field" catch; "no field" end)
