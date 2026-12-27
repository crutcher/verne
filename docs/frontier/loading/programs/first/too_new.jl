module Client
module B
macro fresh()
    2
end
end
macro install()
    Core.eval(__module__, :(using .B: @fresh))
    println("installed")
    esc(Expr(:toplevel, :(println(@fresh)), :(println("after"))))
end
@install
end
