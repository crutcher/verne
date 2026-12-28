# The exporter of the definition writes one image for one call. Here several functions share an image, so that they can be compared, and only the
# functions are given: the argument stays open. Each is called with the least Int64, so that the image has what the exceptions need, too.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export

"The arguments of the run that shows what the image has to hold. `div` is only here to show where the method stops: it needs its exception."
args(f) = f === div ? Any[1, 0] : Any[typemin(Int64)]

function image(path, functions...)
    name = first(splitext(basename(path)))
    programs = [Export.Program(f, () -> args(f)) for (_, f) in functions]
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
    end
    values = [Export.val(f) for (_, f) in functions]
    lazy = Export.ty(Base.LazyString)
    g = Export.gather(programs, Any[values..., lazy])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g,
        io -> println(io, "-- ", join((f for (_, f) in functions), " and "), " for Int64, Julia 1.14.0-rc1."),
        function (io)
            for ((as, _), v) in zip(functions, values)
                println(io, "\nabbrev pub ", as, " : Val\n", as, " = ", Export.whole(v))
            end
            println(io, "\nabbrev pub lazyTy : Ty\nlazyTy = ", Export.whole(lazy))
        end)
    Export.report(name, g, "all entry points")
end

if ARGS[2] == "first"
    image(joinpath(ARGS[1], "Checked.antt"), "callee" => Base.checked_abs, "absCallee" => Base.abs)
else
    image(joinpath(ARGS[1], "Second.antt"), "signCallee" => Base.sign, "negCallee" => Base.checked_neg, "divCallee" => Base.div)
end

# only now, since an image has all names of `Main`
include("trials.jl")
if ARGS[2] == "first"
    trials(joinpath(ARGS[1], "Trials.antt"), ("actual", "Real", Base.checked_abs), ("plain", "Impact", Base.abs))
else
    trials(joinpath(ARGS[1], "MoreTrials.antt"), ("actual", "Sign", Base.sign), ("actual", "Negate", Base.checked_neg))
end
