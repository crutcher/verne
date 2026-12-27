# Test each edit as if it landed last. Keep the installed types fixed.
include("check.jl")
include("inventory.jl")
using .Edit: check, snapshot, unknown, args
include("earlier.jl")

function assess(f, r; kwargs...)
    watches = f === iterate ? [(:applicable, Tuple{Markdown.MD}, "Cmd")] : []
    check(f, r; watch=watches, kwargs...)
end
function compare(file)
    fs = exported()
    tables = IdDict()
    println("version\tfunction\taddition\tverdict\towned\teveryone\tapplicability\treason\tunrestricted")
    for line in eachline(file)
        shape, name, sig, package, file, line = split(line, '\t')
        answer = if shape != "plain"
            unknown("unsupported signature")
        else
            f = fs[name]
            rows = get!(() -> snapshot(f), tables, f)
            matches = filter(m -> ordinary(m) && label(m.sig) == sig, rows === nothing ? Method[] : rows)
            if length(matches) != 1
                unknown(rows === nothing ? "inconsistent inventory" : "unresolved draw")
            else
                m = only(matches)
                assess(f, args(m); omit=m, table=rows)
            end
        end
        println(join((VERSION, name, sig, values(answer)...), '\t'))
        flush(stdout)
    end
end

# The first and last tests share a library load. They add no methods to it.
dest, next = ARGS
if VERSION >= v"1.12.6"
    open(joinpath(dest, "$VERSION.out"), "w") do io
        redirect_stdout(io) do
            compare("draw/$VERSION.draw")
        end
    end
end
if next != "-"
    open(joinpath(dest, "$next.earlier"), "w") do io
        redirect_stdout(io) do
            earlier("draw/$next.draw")
        end
    end
end
if VERSION >= v"1.13.5"
    target = Tuple{typeof(*), AbstractMatrix, AbstractVector}
    same = [m for m in methods(*) if m.sig == target]
    println(VERSION, " equal matrix signature ", length(same), " at ", [m.line for m in same])
end
include("examples.jl")
