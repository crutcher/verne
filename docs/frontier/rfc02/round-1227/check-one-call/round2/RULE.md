# The draw, written before inspecting the sample

Use the official Linux x86-64 Julia 1.14.0-rc1 at -O1, one thread, no
startup file, -C x86-64. The population is distinct methods called by
literal examples in base, test or stdlib under its share/julia. These
give real input shapes and real caller bodies. Resolve against Base in
the stock image. This is a sample of calls reproducible in isolation.
An enclosing test module could shadow a name. No tests are loaded.

Parse sorted .jl files, skipping symlinks and quoted code. Descend into
macro arguments, including test assertions. Take ordinary calls of a
Base function, spelled Base.f or bare and exported. No constructors,
builtins, callbacks or keyword arguments. Allow one to four arguments,
each a literal number, Bool, Char, short String, quoted symbol, nothing,
simple exported type name, or small tuple of those. Keep the syntax,
location, and argument types. The script fixes the exact grammar.
Use only ordinary definitions in the three trees.

For each distinct call signature, infer the outer method without
optimization. Require a direct call in its own frame, a single lookup
split with one covering match and a nonzero method purity field on the
target. A statement flag on its own does not qualify. Take the first
such edge in statement order. The call may be conditional. Report
whether the witness actually reaches the marked method separately.

Give each distinct eligible caller definition one ticket. Use a stable
file, line and signature key. Break ties between eligible sites by seeded
shuffle of sorted keys. Shuffle the sorted distinct callers with a
separate fixed seed and keep the first twenty. No redraws. Before
committing the draw only the program may look at bodies. Print counts
alone. Inspect no name, input, source line or IR from the sample until
the lot, population, rule and trial script are committed.

## Baseline and score

Use the previous round's optional file command at 82c9ade29. A fixed
adapter passes the actual sampled function on its full tuple of unknown
Int64 arguments. A forwarding method handles names such as operators.
Every other input signature stops at the input reader. A refusal, a
timeout, a path that cannot be exported or a sample unsafe to run stays
in the twenty. No calls are made before reviewing the frozen lot for
external effects or unsafe arguments. Type inference during collection
is the only compiler work on candidate methods before the freeze.

Count at most once per ticket. Demand a checked replacement with its
actual optimized statements compared on the definition, a successful
return and the old heap checked. Or count a checked counterexample
on the definition with a concrete input and unequal observations.
A matching native example alone earns nothing. Count an error in a
script as a stop. Record the first obstruction per caller. Group by the
single general change that would remove that obstruction. Try the largest
group first, leaving all twenty and their original scores in place.
Distinguish a statement for a fixed input from a replacement for all
inputs of the selected signature. Never substitute the former for the
latter in the main score.
