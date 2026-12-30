# `getglobal` of a constant `Core.declare_const` made in the same statement (#3812): the statement runs in
# the world before the constant's, where rc2 backdates it and reads it with a WARNING ("Detected access to
# binding `A.w` in a world prior to its definition world"); Verne refuses such a read (R4126), as #2877
# decided for a plain read.
# Lifted by: #3801
module A; end
println(0)
begin
    Core.declare_const(A, :w, 3)
    println(getglobal(A, :w))
end
