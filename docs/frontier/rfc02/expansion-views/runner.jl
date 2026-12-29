# Each main file creates a distinct module. Only that module defines methods.
# Keep the emitted prefix if expansion or execution fails.
VERSION == v"1.14.0-rc2" || error("expected Julia 1.14.0-rc2")
function run_program(path)
    try
        Base.include(Main, path)
        println("done")
    catch err
        cause = err
        while cause isa LoadError
            cause = cause.error
        end
        if cause isa UndefVarError && cause.var === :include
            println("noInclude")
        elseif cause isa UndefVarError && cause.var === Symbol("@absent")
            println("noMacro")
        else
            println("unexpected ", typeof(cause))
            showerror(stderr, err)
            println(stderr)
        end
    end
end

for path in ARGS
    println("# ", basename(dirname(path)))
    run_program(path)
end
