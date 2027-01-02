a = 0
direct() = (global a; a = 1)
direct()
println(a)
a = 0
macro reset()
    :(global a; a = 1)
end
via_macro() = @reset
via_macro(); println(a)
