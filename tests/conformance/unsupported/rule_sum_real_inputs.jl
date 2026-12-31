# docs/rules/collections.md (#3071): Summing a function over a row or column doesn't give it an extra zero.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #101
f(x) = iszero(x) ? missing : x
println(only(sum(f, [1;;]; dims=1)))
