# docs/rules/order.md (#3071): `a[i] = v` evaluates `v` first, then `a`, then `i`.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2061
say(name, x) = (print(name, " "); x)
v = [0]
say("array", v)[say("index", 1)] = say("value", 5)
println(v)
