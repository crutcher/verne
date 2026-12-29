# Read evaluator/count.ts tables in chronological order. The last
# verdict for a program wins. An older count must not look like zero.
function screen(files)
    rows = Dict{String,Tuple{String,String}}()
    for file in files, line in eachline(file)
        id, name, verdict, moves, why = split(line, '\t'; limit=5)
        rows[id] = (verdict, why)
    end
    stops = sort([id for (id, (v, _)) in rows if v == "stops"])
    length(stops) == 107 || error("Expected the 107 stops, found $(length(stops))")
    keys = Dict{String,Vector{Int}}()
    for id in stops
        why = rows[id][2]
        m = match(r"old method not ruled out for((?: [0-9]+)+)\"?$", why)
        if !isnothing(m)
            keys[id] = parse.(Int, split(only(m.captures)))
        else
            startswith(why, "unsupported") || error("Unrecognised stop for $id")
        end
    end
    length(keys) == 84 || error("Expected 84 refusals about an old method")
    possible = filter(id -> haskey(keys,id) && 107 in keys[id], stops)
    println(length(possible), " of 107 stops have the required array key")
    for id in possible
        println(id, '\t', join(keys[id]," "))
    end
    isempty(possible) ? println("The exclusion alone frees zero programs.") :
        println("Upper bound only. Check the remaining obligations and replay these programs.")
end
if abspath(PROGRAM_FILE) == @__FILE__
    screen(ARGS)
end
