# `try`/`catch` and `error` (epic #29, M10; research #1637).
println(1)
r = try
    error("boom")
catch e
    2
end
println(r)
