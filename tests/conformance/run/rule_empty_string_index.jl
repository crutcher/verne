# docs/rules/parsing.md (#3071): `firstindex` of an empty string is 1, an index that the string doesn't have.
# Printed by tools/typescript/src/rules.ts; change its table.
println((firstindex(""), isvalid("", 1), lastindex("")))
