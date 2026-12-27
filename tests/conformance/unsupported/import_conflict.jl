# An import of a name the module already binds (#2354, layer 3): rc1 warns that the import conflicts with
# an existing identifier, and ignores it; Verne writes no warnings yet.
# Lifted by: #2354
sin = 1
import Base: sin
println(sin)
