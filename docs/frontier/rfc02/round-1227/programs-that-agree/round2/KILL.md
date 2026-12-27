# Before looking at the results

Conjecture to attack on Julia 1.14.0-rc2. For an existing Base method with two
or more positional defaults, supplying just its first omitted default has
the same observable effect as supplying none of them. Restrict this to a
pure first default with a known value. Keep all the installed methods.

Search for a skipped intermediate call whose method would already matter.
Require a witness on unmodified Julia code. No invented rival, altered
method, injected effect, changed binding or test double counts. A different
method, lowered instruction list, inferred type or allocation by itself
does not count. Look for different values, mutations or exceptions, and
check that the proposed first value is really the one in the definition.
A false positive from a hand-written overload posing as default syntax
kills that witness. If the only results are such false positives or the
search comes back empty, withdraw the claim that this is an observable
problem in the sample. Report the misses and the actual search boundary.

A second bet is that a successful test of the final answer can leave a
choice of language rules unresolved. Try to show the difference on actual
upstream tests. A fixture that asserts the precise forwarding path defeats
an assertion that the suite cannot see it. Keep this separate from a
failure on an existing function.
