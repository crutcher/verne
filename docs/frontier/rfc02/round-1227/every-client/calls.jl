pick(x::Int64) = x + 1
pick(x) = 99
via(b) = pick(b ? 41 : true)
t001() = (println(via(true)); println(via(false)))
