# A fused dotted call on a scalar runs once per output element.
# Lifted by: #2093
tap(x) = (println("tap ", x); x)
println((+).(tap.(3), (1, 2)))
