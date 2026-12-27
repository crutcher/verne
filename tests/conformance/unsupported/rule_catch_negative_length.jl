# docs/rules/control.md (#3071): `try` catches the error of a negative tuple length, also when the type isn't used.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #1637, #2091
function f(n)
    try
        NTuple{n,Int}
        return "no error"
    catch
        return "caught"
    end
end
println(f(-1))
