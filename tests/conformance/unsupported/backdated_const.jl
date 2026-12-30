# A read, in one top-level statement, of a constant `Core.declare_const` made in it (#2877): the statement
# still runs in the world before the constant's, where the binding has no partition. rc2 backdates the
# constant, prints a WARNING ("Detected access to binding `Main.c7` in a world prior to its definition
# world") and reads it; #2877 decided Verne refuses such a read (R4126) rather than warn about it.
# Lifted by: #2877
println(0)
begin
    Core.declare_const(Main, :c7, 1)
    println(c7)
end
