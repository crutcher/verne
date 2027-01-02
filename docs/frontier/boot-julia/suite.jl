# julia suite.jl MODE FILE SECONDS: runs one of Julia's own test files, a top-level statement at a time, and
# prints its counts as the last line. MODE: `native`, or `base` (the file, `Test` and `Base` as data).
# After SECONDS no new statement starts. Standard output has to be a file: see README.md.
using Test, Random
@eval using BootKernel
let (mode, path, seconds) = ARGS
    path, seconds = abspath(path), parse(Float64, seconds)
    task_local_storage(:SOURCE_PATH, path)
    tests = Test.DefaultTestSet(basename(path))
    program = Meta.parseall(read(path, String); filename = path)
    line = LineNumberNode(1, Symbol(path))
    begun, ran, late, cut, broke = time(), 0, 0, 0, String[]
    for x in program.args
        x isa LineNumberNode && (line = x; continue)
        time() - begun > seconds && (late += 1; continue)
        ran += 1
        BootKernel.STEPS[] = 0
        BootKernel.LIMIT[] = 100_000_000        # for this one statement
        try
            Test.@with_testset tests mode == "native" ? Core.eval(Main, x) :
                Base.invokelatest(BootKernel.run_statement, Main, x, line)
        catch e
            while e isa LoadError
                e = e.error
            end
            e isa BootKernel.StepLimit ? (cut += 1) :
                push!(broke, string("line ", line.line, ": ", first(Base.invokelatest(sprint, showerror, e), 160)))
        end
    end
    c = Test.get_test_counts(tests)
    foreach(b -> println("  ", replace(b, '\n' => ' ')), broke)
    println("COUNTS ", basename(path), " ", mode, " passed ", c.passes + c.cumulative_passes, " failed ",
        c.fails + c.cumulative_fails, " errored ", c.errors + c.cumulative_errors, " statements ", ran, " threw ",
        length(broke), " cut ", cut, " not-reached ", late)
end
