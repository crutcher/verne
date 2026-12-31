# docs/rules/assignment.md (#3071): An untyped global can't take a narrower type after its first assignment.
# Printed by tools/typescript/src/rules.ts; change its table.
# Lifted by: #2798
module A
    global x
    setglobal!(A, :x, "ok")
    try
        global x::AbstractString
        println("accepted")
    catch e
        println(typeof(e))
    end
end
