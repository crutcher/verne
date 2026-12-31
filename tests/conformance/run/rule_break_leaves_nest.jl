# docs/rules/control.md (#3071): `break` in a loop over two ranges leaves both.
# Printed by tools/typescript/src/rules.ts; change its table.
for i in 1:2, j in 1:2
    println((i, j))
    break
end
