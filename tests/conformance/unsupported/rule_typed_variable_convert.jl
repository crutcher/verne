# docs/rules/assignment.md (#3071): A typed variable doesn't call your `convert` for a value that already has the type.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2082
struct D end
Base.convert(::Type{D}, d::D) = error("never called")
f(v) = (x::D = v; x)
println(f(D()))
