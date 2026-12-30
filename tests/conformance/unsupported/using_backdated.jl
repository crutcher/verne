# A name a `using` resolves, which `Core.declare_const` made in the same statement (#3812): its target has
# no partition in the statement's world, and rc2 backdates it and reads it with a WARNING; Verne refuses
# such a read (R4126), as for a plain read (#2877).
# Lifted by: #3801
module A; export w; end
using .A
println(0)
begin
    Core.declare_const(A, :w, 3)
    println(w)
end
