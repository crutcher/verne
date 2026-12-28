# A cycle and an alias. Reading them leaves both cells alone.
const cell = Ref{Any}(nothing)
const alias = cell
cell[] = alias
t001() = alias[] === cell
