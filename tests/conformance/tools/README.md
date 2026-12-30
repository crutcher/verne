# Reading Julia source

From `tests/conformance`, run `../../tools/shell/julia_probe.sh tools/tree.jl FILE`
to print a syntax tree. Use `green.jl` for a lossless tree or `tokens.jl` for tokens.
These tools read source without running it. Syntax errors can produce a tree with diagnostics.

Replace `FILE` with `--batch DIR FILE...` to create a new directory with one result
per argument, numbered from 1. A failed read leaves the directory absent.
`regenerate.sh` uses those numbers to match results to paths, even across folders.
