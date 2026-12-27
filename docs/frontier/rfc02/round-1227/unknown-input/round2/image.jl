# Use the definition's own exporter, but keep two callees in the same
# image. The single-call command in tools/export.jl keeps just one.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export

function image(path)
    functions = (Base.checked_abs, Base.abs)
    programs = [Export.Program(f, () -> Any[typemin(Int64)]) for f in functions]
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, programs)
    Export.settle!(programs)
    for p in programs
        isempty(p.why) || error(p.why)
        isempty(p.note) || error(p.note)
    end
    checked, plain = Export.val.(functions)
    lazy = Export.ty(Base.LazyString)
    g = Export.gather(programs, Any[checked, plain, lazy])
    isempty(g.left_out) || error(g.left_out)
    all(first(item) != :handed_over for item in g.lent) || error("unsupported call")
    Export.write_file(path, g,
        io -> println(io, "-- Base.checked_abs and Base.abs on typemin(Int64), Julia 1.14.0-rc1."),
        function (io)
            println(io, "\nabbrev pub callee : Val\ncallee = ", Export.whole(checked))
            println(io, "\nabbrev pub absCallee : Val\nabsCallee = ", Export.whole(plain))
            println(io, "\nabbrev pub lazyTy : Ty\nlazyTy = ", Export.whole(lazy))
        end)
    Export.report("Checked", g, "both entry points")
end

image(only(ARGS))
include("trials.jl")
trials(joinpath(dirname(only(ARGS)), "Trials.antt"))
