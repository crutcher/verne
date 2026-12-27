# Escaping the same name selects the local binding at the call site.
# Lifted by: #1448
x = 1
macro readx()
    esc(:x)
end
f(x) = @readx()
println(f(7))
