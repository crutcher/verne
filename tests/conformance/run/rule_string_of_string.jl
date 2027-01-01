# docs/rules/parsing.md (#3071): `string(x)` has the text of `x`, but needn't be `x`.
# Printed by tools/typescript/src/rules.ts; change its table.
s = SubString("abc", 2)
println((string('α') === 'α', string(s) == s, string(s) === s))
