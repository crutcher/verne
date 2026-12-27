# docs/rules/order.md (#3071): `v[i] += y` works out the index once, before `y`.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061
a = (i=1,)
v = [0, 0]
v[a.i] += (a = (i=2,); 1)
println(v)
