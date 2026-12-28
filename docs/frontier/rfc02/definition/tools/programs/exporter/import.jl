# Julia's C code writes the warning of an import that finds the name taken.
baremodule A
const origin = 1
end
baremodule B
const origin = 2
end
baremodule C
const origin = 3
end
t001() = nothing
t002() = (Core._import(B, A, :origin, :origin, true); nothing)
t003() = (print(stderr, "from Julia\n"); nothing)
function t004()
    print("before ")
    print(stderr, "left\n")
    Core._import(C, A, :origin, :origin, true)
    print(stderr, "right\n")
    println("after")
    nothing
end
t005() = nothing
