# Main uses a module that exports a function (#2354, layer 2): rc1 then prints the function's type
# `typeof(f)`, and a type the module exports bare, as Main sees them by name, where Verne prints the
# module's name. So the `using` is refused until printing asks what Main sees.
# Lifted by: #2844
println(1)
module A
export f
f() = 2
end
using .A
println(f())
