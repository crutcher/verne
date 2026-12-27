# An unescaped name reads the global despite a local of the same name.
# Lifted by: #1448
x = 1
macro readx()
    :x
end
f(x) = @readx()
println(f(7))
