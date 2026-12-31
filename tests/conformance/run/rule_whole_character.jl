# docs/rules/parsing.md (#3071): A string search can't end halfway through a character.
# Printed by tools/typescript/src/rules.ts; change its table.
println(findnext("a\xce", "aα", 1))
