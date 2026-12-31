# docs/rules/collections.md (#3071): Broadcast assignment must copy the off-diagonal entries even when the two matrices store opposite triangles.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2355
using LinearAlgebra
a = Symmetric(zeros(2, 2), :L)
a .= Symmetric([1 2; 2 3], :U)
println(a[2, 1])
