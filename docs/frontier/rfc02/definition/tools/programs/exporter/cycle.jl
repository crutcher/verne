# An object that holds itself, and a second name for it. Reading them changes nothing.
const cell = Ref{Any}(nothing)
const alias = cell
cell[] = alias
t001() = alias[] === cell
