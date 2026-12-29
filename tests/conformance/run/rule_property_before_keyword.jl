# docs/rules/order.md (#3071): In `a.f(...)`, `a.f` is read before the value of a keyword is evaluated.
# Printed by tools/typescript/src/rules.ts; change its table.
a = (f=string,)
println(a.f(10; base=(a = (f=repr,); 2)))
