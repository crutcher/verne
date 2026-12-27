# Splatting an interpolated tuple inserts separate call arguments.
# Lifted by: #1447
args = (:x, 2)
println(:(f($(args...))))
