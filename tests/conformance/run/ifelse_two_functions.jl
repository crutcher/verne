# `Base.ifelse` is a function with one method, which calls the builtin `Core.ifelse`: two functions (#4424).
println(Core.ifelse === ifelse, " ", Base.ifelse === ifelse)
println((Core.ifelse, 1), " ", (ifelse, 1))
println(ifelse isa Core.Builtin, " ", Core.ifelse isa Core.Builtin, " ", ifelse isa Function)
println(typeof(Core.ifelse), " ", typeof(ifelse))
f(g) = g === ifelse ? 1 : 2
println(f(Core.ifelse), " ", f(ifelse))
println(ifelse(true, 1, 2), " ", Core.ifelse(false, 1, 2), " ", ifelse(1 > 2, "a", 'b'))
# `print` leaves `Core` out, as it does for the other builtins that Main doesn't see.
println(Core.ifelse, " ", ifelse, " ", Core.sizeof, " ", Core.get_binding_type)
println((Core.sizeof, Core.get_binding_type, Core.isdefined))
println(string(Core.ifelse), " ", repr(Core.ifelse), " ", repr(ifelse))
try
    ifelse(1, 2, 3)
catch
    println("no method")
end
