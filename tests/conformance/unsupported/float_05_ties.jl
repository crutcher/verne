# Narrowing two consecutive midpoints rounds to even in opposite directions.
# Lifted by: #1596
a = Core.Intrinsics.fptrunc(Float32, 16777217.0)
b = Core.Intrinsics.fptrunc(Float32, 16777219.0)
println((a, b))
