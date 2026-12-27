include(ARGS[1])
@assert VERSION == v"1.14.0-rc1"
let answers = (t001(), t002())
    @assert answers == (true, ARGS[2] != "distinct-min")
    info, rt = only(code_typed(branch, (Bool,)))
    stmt = only(info.code)
    @assert rt === Bool && stmt isa Core.ReturnNode && stmt.val === true
    println(ARGS[2], " ", answers, ", optimized branch ", stmt)
end
