# Case 0014. Blank lines change the indentation of a triple-quoted string

Issue #3040 records the difference in Julia 1.14.0-rc1 and rc2.
The middle line in this example has exactly one space.

```julia
s = "\"\"\"\n  x\n \n  y\"\"\""
println(repr(Meta.parse(s)))
```

Julia prints `" x\n\n y"`. The blank line sets the prefix to one space.
Removing that space changes both lines with text and empties the blank line.

## Why it qualifies

The manual (`doc/src/manual/strings.md:625–630`) gives two rules. Ignore
lines of just spaces or tabs when choosing the prefix. Then remove it
from each line that starts with it, including blank lines. The opening
line is exempt and the closing delimiter's line always counts.

In rc1, `JuliaSyntax/src/julia/parser.jl:3491–3523` skips a line only
when it starts with a line break. The parser's tests tolerate a difference
from the old parser here (`JuliaSyntax/test/test_utils.jl:72–91`).
We follow the manual.

## What Verne does

Verne prints `"x\n \ny"`. The two lines of text set a prefix of two
spaces. The line with one space keeps it. An equal number of tabs and
spaces need not match, so the parser compares the bytes before stripping.

Run `tests/conformance/run/triple_blank_indent.jl` on Verne and Julia.
Its `.out` keeps Julia's answer. The parser test
`parses_blank_lines_with_the_whole_indent_or_none` checks the tree,
including tabs, CRLF and interpolation. Remove this difference when
Julia follows the same rule.
