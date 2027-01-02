# julia run.jl MODE FILE OUT LIMIT: runs a Julia file, and writes how it ended to OUT and what it cost to OUT.loans.
# MODE: `native` (the host's own `include`), `base` (Base as data), `front` (parser and lowerer too).
let (mode, path, out, limit) = ARGS
    path = abspath(path)
    failure = if mode == "native"
        try
            Base.include(Main, path)
            nothing
        catch e
            e isa LoadError ? e.error : e
        end
    else
        @eval Main using BootKernel
        Base.invokelatest() do
            BootKernel.FRONT[] = mode == "front"
            BootKernel.LIMIT[] = parse(Int, limit)
            BootKernel.run_file(path)
        end
    end
    while failure isa LoadError
        failure = failure.error
    end
    flush(stdout)
    write(out, failure === nothing ? "ok" :
        first(split(Base.invokelatest(sprint, showerror, failure), '\n')), "\n")
    mode == "native" || Base.invokelatest() do
        open(out * ".loans", "w") do io
            println(io, "steps ", BootKernel.STEPS[])
            println(io, "methods ", length(BootKernel.METHODS))
            for ((kind, what), n) in BootKernel.LOANS
                println(io, kind, " ", what isa Union{Core.Builtin,Core.IntrinsicFunction} ? nameof(what) : what, " ", n)
            end
        end
    end
end
