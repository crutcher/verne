# The reference for an example: what rc1 shows for its inputs, each evaluated at top level as the REPL's driver would.
# The example is alone in `Main`: this function stands in a module that has no name there, and an example's own `show` or `println` isn't its own.
Base.invokelatest(Base.Core.eval(Base.Module(:Shown), quote
    function show_inputs(path)
        for s in split(read(path, String), "\n\x01\n"; keepempty = false)
            # At a terminal the previous display is visible before the next
            # prompt. A redirected file can otherwise let a child write first.
            Base.flush(Base.stdout)
            try
                value = include_string(Main, String(s), "REPL")
                setglobal!(Base.MainInclude, :ans, value)
                (value === nothing || endswith(rstrip(s), ';')) && continue
                Base.invokelatest(show, IOContext(stdout, :limit => true, :module => Main), MIME("text/plain"), value)
                Base.invokelatest(println)
            catch e
                # include_string adds one. A macro of the example that throws has one of its own, and the prompt shows that.
                e isa LoadError && (e = e.error)
                Base.invokelatest(print, "ERROR: "); Base.invokelatest(showerror, stdout, e); Base.invokelatest(println)
            end
        end
    end
end), Base.ARGS[1])
