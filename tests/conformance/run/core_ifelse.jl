# `Core.ifelse` takes both values, so both are computed, and its condition is a `Bool` (#4424).
say(x) = (println("say ", x); x)
println(Core.ifelse(true, say(1), say(2)))
println(Core.ifelse(1 > 2, "a", 'b'))
println(Core.ifelse(false, 1, nothing))
f = Core.ifelse
println(f(true, 1.5, 2))
g(c, x, y) = Core.ifelse(c, x, y)
println(g(false, (1, 2), (3, nothing)))
