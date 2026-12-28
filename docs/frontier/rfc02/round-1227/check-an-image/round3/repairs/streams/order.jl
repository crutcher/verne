# Calls around the warning must stay on the right stream and in order.
baremodule A
const origin = 1
end
baremodule B
const origin = 2
end
t001() = nothing
function t002()
    print("before ")
    print(stderr, "left\n")
    Core._import(B, A, :origin, :origin, true)
    print(stderr, "right\n")
    println("after")
    nothing
end
t003() = nothing
