# Use the pinned build or a rebuild with the same intfuncs.jl. The driver
# compares the entire resulting image to the one from the pinned commit.
const build = "f749cbccfe3913bcc24a7c57be4dc5479af019fb"
const tag = "ca0c5c992f978e223b91217c95ee1c758f5b1eba"
occursin(r"^1\.14\.0-rc2\.[0-9]+$", string(VERSION)) || error("expected an rc2 build")
println("exporting Julia ", VERSION, " ", Base.GIT_VERSION_INFO.commit, " against ", build)
let source = joinpath(ENV["DEFINITION"], "tools", "export.jl")
    Base.include_string(Main, replace(read(source, String),
        "include(\"" => "include(\"" * dirname(source) * "/",
        "v\"1.14.0-rc2\")" => "v\"1.14.0-rc2\", VERSION)"), source)
end
using .Export

# The old reductions run in a fresh namespace in the same build. Keep their
# own binary methods and their source line numbers. Neither witness enters
# the binary loop. The exception helper they call by name is still in Base.
module Old
using Base: BitInteger, checked_abs, checked_mul, @assume_effects
function gcd end
function lcm end
end
let original = readlines(ARGS[1])
    wanted = [53:64; 68:95; 136:144; 161:162]
    Base.include_string(Old, join((i in wanted ? s : "" for (i,s) in enumerate(original)), "\n"), "intfuncs.jl")
    repaired = readlines(joinpath(ARGS[2], "repair.jl"))
    original[65:66] == repaired[54:55] || error("different gcd overflow helper")
end

function trace(dir)
    m, M = typemin(Int64), typemax(Int64)
    samples = [(1,m,m), (0,m,m), (m,m,3), (m,m,m), (m,m,0), (0,0,0), (-6,10,15),
        (1,2,3), (0,M,2), (1,M,2), (m,1,1), (3,7,2), (2,0,3), (10,1,1)]
    programs = [Export.Program(f, () -> Any[args...]) for f in (gcd, lcm) for args in samples]
    old = [Export.Program(Old.gcd, () -> Any[1,m,m]), Export.Program(Old.lcm, () -> Any[0,m,m])]
    append!(programs, old)
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
    end
    all(p -> p.ended[1] && p.ended[2] isa OverflowError, old) || error("old witness changed")
    functions = ["newG" => gcd, "newL" => lcm, "oldG" => Old.gcd, "oldL" => Old.lcm]
    values = [Export.val(f) for (_, f) in functions]
    g = Export.gather(programs, Any[values...])
    isempty(g.left_out) || error(g.left_out)
    println(Export.counts(g))
    rows = Dict(first(t) => last(t) for t in split.(readlines(joinpath(ENV["DEFINITION"],"table.tsv")), '\t'))
    for (k,v) in Export.lent(g)
        println(k, " ", join(v, " "))
        k in ("builtins", "intrinsics") || error("other primitive")
        for item in v
            rows[item == "===" ? "egal" : item] != "-" || error(item)
        end
    end
    Export.write_file(joinpath(dir, "src", "BaseImage.antt"), g,
        io -> println(io, "-- Base at ", build, " with the two folds in Old from ", tag, "."),
        function(io)
            for ((label, f), v) in zip(functions, values)
                println(io, "\nabbrev pub ", label, " : ℕ\n", label, " = ", Export.NUMBER[typeof(f).name])
            end
        end)
    for (label, f) in functions
        method = which(f, (Int64, Int64, Int64))
        r = Export.ran(method)
        println(label, " ", Export.NUMBER[typeof(f).name], " ", method, " ", length(r.code))
        open(joinpath(dir, label * ".stmt"), "w") do io
            foreach(s -> println(io,Export.whole(s)), r.code)
        end
    end
end
trace(ARGS[2])
