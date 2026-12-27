# A stronger test of the explanation, fixed before the long inputs

The earlier measurements used a two-byte alphabet product and some very
short variants. They suggested a way of predicting which reversals will
break the index law. The table in src/Lib.antt now says which adjacent
tags a decoder could emit. Use that table to predict the exact outcome
for longer strings from Julia's tests. No more hand selection.

Look in the four pinned files strings/{basic,types,util,stringview}.jl.
Take every text match, even in comments, for double quotes containing
only two or more consecutive backslash-x byte escapes, or brackets
containing only two or more comma-separated 0x byte literals with optional
spaces. A byte has exactly two hex digits. These are byte sources, never
evaluated Julia text. Deduplicate by bytes. Concatenate every ordered pair,
including self pairs. Deduplicate again. Every result has at least four
bytes. The denominator is the number of distinct results.

Ask the reverseind equation once per result, using every output index.
A broken equation is a raw difference and a repeat of the existing
specification failure. Record whether a missing character makes any
possible index answer impossible. Other verdict rules are as in DRAW.md.

Predict from the original characters, before reversing the string. Look
for a pair whose tags in reverse order the proof table forbids. I expect
exact agreement, including on invalid inputs that pass. Any mismatch
refutes that prediction. Compare with simply predicting failure whenever
the input is invalid. If that predicts as well or the new draw has no
violations, the table has not earned its cost on this sample.
