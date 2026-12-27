# Where anonymous function names change

From the repository root, run `nice -n 19 bash docs/frontier/rfc02/round-1227/count-on-rc2/blind/replay.sh`.
Set `EVAL_WORK` to the original absolute work folder from the count.
The script uses Bash, jq, GNU command line tools and Julia 1.14.0-rc2.
Set `RC2` to an absolute path to that binary if it lives outside the default
installation. Only use trusted jobs. The script executes their saved Julia
code. It writes to `$EVAL_WORK/blind`.

The first probe varies two choices in fresh modules. It adds or omits a
`map` do block, then evaluates either the original expressions or the thunks
already lowered from them. Each row gives the type name stored in a thunk
and the function name printed during evaluation. Two separate statements
distinguish an initial shift from a shift that grows after each statement.

The second probe compares the two-line file, the live output of
`yardstick/lower.jl` and Julia's replay of its thunks. The final probe
runs the six retained wrappers in separate Julia processes. It checks that
the two stored references agree, compares both replay streams with
`answer.json` byte for byte and prints the stdout changes from the references.
It handles only jobs without a setup record. It does not rebuild images,
run the evaluator or establish that the definition is correct in general.
