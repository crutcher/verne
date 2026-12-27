# A keyword the method doesn't take (#1851): rc1's MethodError through Base.kwerr.
# Lifted by: #1851
scaled(x; by = 2) = x * by
println(scaled(3; by = 1))
try
    scaled(3; times = 2)
catch e
    println(typeof(e))
end
