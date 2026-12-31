# docs/rules/parsing.md (#3071): An array inside a command word makes one word per element, each with the same prefix.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2060
xs = ["one", "two"]
println(`echo pre$xs`[3])
