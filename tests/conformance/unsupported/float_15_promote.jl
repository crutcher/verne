# Mixing Float16 with Float32 keeps a unit that Float16 alone would lose.
# Also needs Float16 conversion and mixed addition with Float32.
# Lifted by: #1596
println(repr(Float16(2048.0) + 1f0))
