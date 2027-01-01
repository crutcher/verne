# docs/rules/control.md (#3071): `for` keeps the value that it started to iterate, also when the loop gives its name a new one.
# Printed by tools/typescript/src/rules.ts; change its table.
let iter = (1, 2)
    for x in iter
        println(x)
        iter = ()
    end
end
