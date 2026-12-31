# The method need never be called for lowering to reject its body (#1057).
f(x) = x && continue
println(1)
