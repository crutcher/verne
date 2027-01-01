# `ifelse` takes both values, so both are computed, and its condition is a `Bool` (#4424).
say(x) = (println("say ", x); x)
println(ifelse(true, say(1), say(2)))
println(ifelse(1 > 2, "a", 'b'))
println(ifelse(false, 1, nothing))
f = ifelse
println(f(true, 1.5, 2))
println(Core.ifelse(false, 1, 2))
