# This is one program for definition/tools/export.jl --batch.
# It checks what Base does after the C call, including keys and exceptions.
function t001()
    s = "éa"
    re = Regex(string("(?<z>", "a)(?<aaa>b)?()"), "i")
    m = match(re, s, 3)
    println(m.match, ",", m.offset, ",", m.offsets[2], ",", m.offsets[3])
    println(m["z"], ",", m[:aaa] === nothing, ",", haskey(m, "absent"))
    println(m.regex === re, ",", re === Regex(re.pattern, "i"))
    for r in (r"."a, r".."a, r".(..)"a)
        try
            a = match(r, s, r.pattern == ".(..)" ? 1 : 2)
            println(a.offset, ",", ncodeunits(a.match))
        catch err
            err isa StringIndexError || rethrow()
            println("StringIndexError ", err.index)
        end
    end
    println(match(r"(\d)", "a٣")[1])
    println(match(r"(\w+)", SubString("‼élan", 4)).offset)
    println(match(Regex("a\0b"), "a\0b").match)
    println(occursin(r"xy", "abc"))
    for key in keys(m)
        println(key)
    end
    nothing
end
