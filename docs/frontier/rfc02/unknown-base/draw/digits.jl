# Keep the vector-producing wrapper apart from the scalar image.
include(joinpath(ENV["DEFINITION"], "tools", "export.jl"))
using .Export
function wrapper(path)
    ps = [Export.Program(digits, ()->Any[x]) for x in (0,37,typemax(Int64))]
    Export.begin_the_world()
    Export.begin_with_the_known()
    foreach(Export.try_out!, ps)
    Export.settle!(ps)
    for p in ps
        println("digits ",p.given(), " toy moves ",p.steps," ",p.why," ",p.note)
    end
    all(p->isempty(p.why) && isempty(p.note), ps) || error("digits observation")
    f = Export.val(digits)
    g = Export.gather(ps,Any[f])
    Export.report("Wrapper",g,"digits")
    isempty(g.left_out) && all(first(item) != :handed_over for item in g.lent) || error("incomplete digits image")
    Export.write_file(path, g, io->println(io,"-- digits"), io->println(io,"\nabbrev pub call3 : Val\ncall3 = ",Export.whole(f)))
end
wrapper(only(ARGS))
