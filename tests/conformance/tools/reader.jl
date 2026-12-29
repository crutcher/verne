# Shared by tokens.jl, tree.jl and green.jl. A single file goes to stdout.
# With --batch DIR FILE... the results are DIR/1, DIR/2, ... in argument order.
# DIR must be new. Publish it only after every file has been read and printed.
function reader(render, args)
    length(args) == 1 && return render(stdout, only(args))
    length(args) >= 3 && args[1] == "--batch" ||
        error("expected FILE or --batch DIR FILE...")
    dir = args[2]
    mktempdir(dirname(abspath(dir))) do stage
        for (i, path) in enumerate(args[3:end])
            try
                open(joinpath(stage, string(i)), "w") do io
                    render(io, path)
                end
            catch
                println(stderr, "failed to read or print ", path)
                rethrow()
            end
        end
        mv(stage, dir)
    end
end
