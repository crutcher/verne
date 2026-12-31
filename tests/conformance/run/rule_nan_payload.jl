# docs/rules/numbers.md (#3071): Arithmetic may change the bits of a NaN.
# Printed by tools/typescript/src/rules.ts; change its table.
f(x) = Core.Intrinsics.bitcast(Int, Core.Intrinsics.ceil_llvm(x))
x = Core.Intrinsics.bitcast(Float64, 9218868437227405313)
println(f(x))
