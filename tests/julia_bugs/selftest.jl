# Run the real process boundary, including the forced stop, without any known Julia bug.
include("run.jl")
binary = first(Base.julia_cmd().exec)
mktempdir() do dir
    file = joinpath(dir, "sample.jl")
    write(file, "println(1)\nprintln(2)\n")
    expected = ["1", "2"]
    @assert check(binary, file, expected).status == "right"
    @assert check(binary, file, ["1", "3"]).status == "wrong"
    @assert check(binary, file, ["0", "2"]).status == "wrong"
    @assert check(binary, file, expected; applicable=false).status == "not for this platform"
    write(file, "println(1)\nprintln(1.000000000000001)\n")
    @assert check(binary, file, ["1", "1.000000000000001"]).status == "right"
    @assert check(binary, file, ["1", "1.000000000000002"]).status == "wrong"
    write(file, "println(1)\nerror(\"sample exception\")\n")
    failure = check(binary, file, expected)
    @assert failure.status == "error" && failure.lines == ["1"]
    @assert occursin("sample exception", failure.detail)
    write(file, "println(1)\nflush(stdout)\nwhile true end\n")
    timeout = check(binary, file, expected; seconds=3)
    @assert timeout.status == "timed out" && timeout.lines == ["1"]
end
println("All five outcomes passed.")

@assert options(["--jobs", "4", "540", "540"]).jobs == 4
@assert length(options(["540", "540"]).cases) == 1
@assert all(c -> !c.open, options(String[]).cases)
@assert onset(HISTORY[3583]) == RC && HISTORY[3583][1] == "wrong"
@assert onset(HISTORY[2888]) == "1.12.6"
@assert onset(HISTORY[540]) == OLD
@assert silent_change(only(options(["3590"]).cases))
@assert all(c -> c.open || (HISTORY[c.id][5] != "right" &&
            regression(c) == (HISTORY[c.id][4] == "right")), CASES)

# An open case remains visible but contributes to neither breakdown.
cases = options(["3583", "189"]).cases
observed = measure(binary, "test", Sys.WORD_SIZE, cases, 1)
mktemp() do path, io
    redirect_stdout(io) do
        report(cases, [observed], true)
    end
    seekstart(io)
    text = read(io, String)
    @assert occursin("Open [#189]", text)
    @assert occursin("1.14 regressions (1 selected)", text)
    @assert occursin("| Linear algebra | 1 | 1 |", text)
    @assert occursin("| $RC | 1 | 1 |", text)
    @assert !occursin("| Strings and parsing | 1 |", text)
end
println("Selection, text comparison and history summaries passed.")
