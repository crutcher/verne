# Main uses a module that exports a function (#2354, layer 2; #2844): Main calls it by its bare name, and
# then prints its type `typeof(f)` bare, as rc1's `show_type_name` does for a name Main sees.
println(1)
module A
export f
f() = 2
end
println(typeof(A.f))
using .A
println(f())
println(typeof(f))
println(typeof(A.f))
