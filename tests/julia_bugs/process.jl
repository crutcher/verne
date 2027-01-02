# Keep output separate from diagnostics. Files avoid a full pipe blocking the child.
# Only the first diagnostic belongs in a table. Keep stack traces out of stored results.
function capture(binary, args; seconds=15)
    mktempdir() do dir
        out = joinpath(dir, "stdout")
        err = joinpath(dir, "stderr")
        cmd = Cmd(`$binary -O1 --startup-file=no --threads=1 --color=no $args`; dir=dir)
        env = addenv(cmd, "TMPDIR"=>dir, "TMP"=>dir, "TEMP"=>dir,
                     "JULIA_LOAD_PATH"=>"@stdlib", "OPENBLAS_NUM_THREADS"=>"1",
                     "JULIA_DEPOT_PATH"=>joinpath(dir, "depot") * (Sys.iswindows() ? ";" : ":"))
        child = run(pipeline(ignorestatus(env), stdout=out, stderr=err); wait=false)
        local expired
        try
            timedwait(() -> process_exited(child), seconds; pollint=0.025)
        finally
            expired = process_running(child)
            expired && kill(child, Base.SIGKILL)
            wait(child)
        end
        lines = readlines(out)
        if expired
            return (; lines, status="timed out", detail="limit of $seconds seconds")
        elseif child.termsignal != 0
            return (; lines, status="error", detail="crashed (signal $(child.termsignal))")
        elseif !success(child)
            errors = readlines(err)
            diagnostic = findfirst(s -> startswith(s, "ERROR:"), errors)
            detail = isnothing(diagnostic) ? "exit $(child.exitcode)" : errors[diagnostic]
            return (; lines, status="error", detail=replace(detail, dir => "<temp>"))
        end
        (; lines, status="ok", detail="")
    end
end

# Compare both lines, in order, as text. A control failure cannot count as a pass.
function check(binary, file, want; applicable=true, seconds=15)
    applicable || return (; lines=String[], status="not for this platform", detail="")
    result = capture(binary, [abspath(file)]; seconds)
    result.status == "ok" || return result
    status = result.lines == want ? "right" : "wrong"
    (; result.lines, status, result.detail)
end
