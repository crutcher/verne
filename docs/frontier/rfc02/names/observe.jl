# Run each program in a fresh parent module of the given edition, with a file for its output and one for its standard error stream.
# Observe committed names outside the evaluation, even if a module or file failed part way through.
# The error, and what it is about: the name, or the file. Any error that isn't one of these three stops the run.
function status(e)
    while e isa LoadError || e isa InitError
        e = e.error
    end
    e isa UndefVarError && return (1, string(e.var))
    e isa ErrorException && e.msg == "stop" && return (2, "-")
    file = e isa SystemError ? match(r"^opening file \"(.*)\"$", e.prefix) : nothing
    file !== nothing && e.errnum == Libc.ENOENT && return (3, basename(file[1]))
    throw(e)
end

function snapshot(parent, err, about, edition)
    member(m, k) = m isa Module && isdefined(m, k) ? getglobal(m, k) : 0
    m = member(parent, :M)
    a = member(parent, :A)
    for x in (m, member(m, :A), member(m, :B), member(m, :C))
        @assert !(x isa Module) || Core.get_edition(x) == edition
    end
    println("end ", join((err, Int(m isa Module), member(m, :K), member(m, :X), member(m, :Y), member(a, :K), about), ' '))
end

@assert VERSION == v"1.14.0-rc2" && Base.JLOptions().depwarn == 2
@assert Core._toplevel_eval === (ARGS[1] == "old" ? Base.fl_toplevel_eval : Base.JuliaLowering.__script_exit_eval)
for line in eachline(ARGS[2])
    path, minor = split(line, '\t')
    edition = (1, parse(Int, minor))
    parent = Module(gensym(:Driver))
    Core.set_edition(parent, edition)
    open(path * "." * ARGS[1] * ".out", "w") do out
        open(path * "." * ARGS[1] * ".err", "w") do err
            redirect_stdio(stdout=out, stderr=err) do
                said = try
                    Base.include(parent, path)
                    (0, "-")
                catch e
                    status(e)
                end
                Base.invokelatest(snapshot, parent, said..., edition)
            end
        end
    end
    println(path)
end
