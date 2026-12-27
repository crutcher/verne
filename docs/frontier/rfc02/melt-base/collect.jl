# Export the same signature with the Number iterator used by Julia.
t001() = length(Base.collect_to!([1, 2], 3, 1, 1))
