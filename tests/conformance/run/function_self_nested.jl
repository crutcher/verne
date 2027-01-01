var"#self#" = 19
let
    f(x=var"#self#") = x
    println(f())
end
function outer()
    f(x=var"#self#") = x
    f() === f
end
println(outer())
