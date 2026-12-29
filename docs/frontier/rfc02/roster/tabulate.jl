# Require the proof checker to establish every numeric result again.
# The independent TSV fixes the number and order of matches in each row.
const outcomes = ("same", "other", "none", "stop", "invalid", "ambiguous")
const fits = ("yes","no","unknown")
function tabulate(io, id, extra)
    matches = split.(readlines(joinpath(id,"matches.tsv")), '\t')
    control = Dict{String,Vector{String}}()
    for line in eachline(joinpath(id, "control.tsv"))
        q, s = split(line, '\t')
        push!(get!(control, q, String[]), s)
    end
    data = [parse.(Int,[n.match for n in eachmatch(r"\d+", m.match)])
            for m in eachmatch(r"\([^()]*\)", read(joinpath(id,"nf"),String))]
    @assert length(data) == parse(Int,last(matches)[2])
    @assert all(x -> length(x)==5, matches)
    file = joinpath("src", id*"Score.antt")
    open(file, "a") do proofs
        for (i,row) in enumerate(data)
            lines = filter(m -> m[2]==string(i), matches)
            @assert sort(control[first(lines)[3]]) == sort([m[5] for m in lines]) (id,i)
            @assert length(row)==5+5*length(lines)
            raw, final, leaf, ordinary, required = row
            println(proofs, "pub row$i : q$i ≡ [ ", join(row, ", "), " ]")
            println(proofs, "row$i = refl")
            for (j,m) in enumerate(lines)
                @assert m[1]==id && m[4]==string(j)
                h,l,r,b,f = row[5*j+1:5*j+5]
                @assert h in 0:1 && l in 0:1 && r in 0:1 && b in 0:1
                target = (startswith(id, "C") || startswith(id, "D")) && i > 10 ? extra : io
                println(target, join((m..., outcomes[raw], outcomes[final],
                    leaf, ordinary, required, h,l,r,b, fits[f], Int(h+l+r==0)), '\t'))
            end
        end
    end
end

function write_table(file, ids, extra = nothing)
    open(file, "w") do io
        header = "image\tq\tquery\trank\tsignature\traw\tguard\tleaf\tordinary\trequired\theld\tlisted\tmandatory\tdefeated\tfit\tmissing"
        println(io, header)
        isnothing(extra) || println(extra, header)
        for id in ids
            tabulate(io,id,extra)
        end
    end
end
open("additional.tsv", "w") do io
    write_table("census.tsv", ARGS, io)
end
write_table("reduced.tsv", ["Reduced"])
write_table("listed.tsv", ["Listed"])
