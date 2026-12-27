# Run each program with a fresh parent module. Observe committed names
# outside the evaluation, even if a module or file failed part way through.
function status(e)
    while e isa LoadError || e isa InitError
        e = e.error
    end
    e isa UndefVarError && return 1
    e isa ErrorException && e.msg == "stop" && return 2
    e isa SystemError && return 3
    throw(e)
end

function snapshot(parent, err)
    member(m, k) = m isa Module && isdefined(m, k) ? getglobal(m, k) : 0
    m = member(parent, :M)
    a = member(parent, :A)
    fields = (err, Int(m isa Module), member(m, :K), member(m, :X), member(m, :Y), member(a, :K))
    println("end ", join(fields, ' '))
end

@assert VERSION == v"1.14.0-rc2" && Base.JLOptions().depwarn == 2
@assert Core._toplevel_eval === (ARGS[1] == "old" ? Base.fl_toplevel_eval : Base.JuliaLowering.__script_exit_eval)
for path in eachline(ARGS[2])
    parent = Module(gensym(:Driver))
    println("begin ", path)
    err = try
        Base.include(parent, path)
        0
    catch e
        status(e)
    end
    Base.invokelatest(snapshot, parent, err)
end
