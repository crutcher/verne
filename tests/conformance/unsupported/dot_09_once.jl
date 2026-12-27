# An ordinary scalar argument is computed once for the whole broadcast.
# Lifted by: #2093
tap(x) = (println("tap ", x); x)
println((+).(tap(3), (1, 2)))
