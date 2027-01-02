# Arithmetic and logic on `missing` (#3194): Base's `missing.jl` gives `+`, `-`, `!` and the rest methods of
# `Missing` by `@eval` loops, which the prelude holds as rc2 makes them (#4424).
println(missing == 1)
println(missing + 1)
