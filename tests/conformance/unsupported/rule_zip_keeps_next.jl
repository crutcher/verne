# docs/rules/collections.md (#3071): An empty input to `zip` leaves a stateful input untouched, even inside `enumerate`.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #3152
a = Iterators.Stateful(1:3)
b = Iterators.filter(isodd, 2:2)
println((length(collect(zip(enumerate(a), b))), popfirst!(a)))
