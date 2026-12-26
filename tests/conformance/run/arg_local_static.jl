# A method's declarations are checked in order: `local x, T` names the argument first (#1054), where
# `local T, x` would name the static parameter (#1519).
println(1)
f(x::T) where T = (local x, T; 1)
