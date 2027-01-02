# `string` of a closure (#1071): rc2 writes its own name, as `#1`, and the default text, `var"#1#2"()`, would be wrong
# (R4611).
# Lifted by: #4424
f = x -> x
println(length(string(f)) > 0)
