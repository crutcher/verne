# Base's `error(msg...)` with several parts (#2978): the message is `Main.Base.string` of them all.
x = 3
println(x)
error("x is ", x, ", half of it ", x / 2)
