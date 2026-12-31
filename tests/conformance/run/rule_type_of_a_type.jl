# docs/rules/types.md (#3071): The type of a type is `DataType`, `UnionAll`, `Union` or `Core.TypeofBottom`.
# Printed by tools/typescript/src/rules.ts; change its table.
println((typeof(Int), typeof(Vector), typeof(Union{Int,String}), typeof(Union{})))
