# Before trying the second experiment

Try to carry a safety proof for real code to a different method table.
The proposed guard should inspect the answers a caller needs. It should
admit a change in an answer when the proof can tolerate the change.

Kill the claim if a table passes and the real execution can escape or
cause an effect the claim excludes. Try a new ambiguity, an unchanged
winner with a changed dependency, and an extension that changes a value
used later. Check for effects before a throw. Do not count a stop or
exhausted budget as safe.

Kill the useful part if the guard needs the conclusion as input, runs
the disputed callback to learn its effects, accepts only the original
table or has no positive case with a changed answer. A rule that only
works for an invented client does not count.
