# The six observations are independent of the executable running the report.
const BUILDS = ["1.10.11", "1.11.9", "1.12.6", "1.13.5", RC, "our repaired build"]
const OUTCOMES = Dict("R" => "right", "W" => "wrong", "E" => "error")

function read_history(path)
    header, rows... = readlines(path)
    split(header, '\t') == ["issue"; BUILDS] || error("Unexpected history header")
    results = Dict{Int,Vector{String}}()
    for row in rows
        id, codes... = split(row, '\t')
        n = parse(Int, id)
        haskey(results, n) && error("Duplicate history for #$n")
        length(codes) == length(BUILDS) || error("Incomplete history for #$n")
        results[n] = [OUTCOMES[code] for code in codes]
    end
    sort(collect(keys(results))) == sort([c.id for c in CASES if !c.open]) ||
        error("Case and history lists differ")
    results
end

const HISTORY = read_history(joinpath(@__DIR__, "history.tsv"))

# Date the current run of failures, even if an older failure was fixed in between.
function onset(results)
    lastpass = findlast(==("right"), results[1:5])
    isnothing(lastpass) && return OLD
    lastpass == 5 && return "passed on $RC"
    BUILDS[lastpass + 1]
end

age(c) = onset(HISTORY[c.id])
regression(c) = age(c) == RC
silent_change(c) = HISTORY[c.id][4:5] == ["error", "wrong"]

function history(c)
    c.open && return "provisional answer"
    silent_change(c) && return "failed since $(age(c)), error became wrong answer in $RC"
    "failed since $(age(c))"
end
