# A type whose name isn't a valid one (#1856, #4640): it prints in `var"…"`.
println(1)
struct var"a b" end
println(var"a b"())
