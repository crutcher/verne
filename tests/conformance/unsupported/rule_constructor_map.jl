# docs/rules/collections.md (#3071): Mapping a type over a collection keeps whatever its calls return.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #101
struct A end
A(x::Int) = x
try
    println(map(A, [1, 2]))
catch e
    println(typeof(e))
end
