# Follow-up draw after A–C, before checking character searches

The two-byte run found the same boundary for reverse, filter and ordinary
concatenation. That is one source of surprising results. Can we predict
what happens on a different operation at that boundary? No search code
from Base is needed to make this prediction.

Take each of the 56 × 64 attaching pairs a,b from B. Build ordinary
String values. Write A and B for the Char obtained by reading a and b
alone. They occur separately in Julia's test at strings/stringview.jl:237.
Check that the two-byte string has exactly one character distinct from
both. That is the premise. Perform these independent trials per pair.

* Search for A in a,b,a with findfirst and for B in b,a,b with findlast
  (strings/search.jl:50,86). Only index 3 and index 1 respectively work.
  A byte search without the boundary check could return 1 and 3.
* On a,b, use occursin for A and B (strings/search.jl:398), startswith for
  A and endswith for B (strings/basic.jl:82,92). All should be false.
* Compare the lazy reverse of b,a and lazy filter of a,'x',b to the
  corresponding operations on vectors of characters. See iterators.jl:15,
  822 and the string reverse docstring in base/strings/stringview.jl:32–43.

Eight trials per pair. No other lengths or encodings. Same verdict rules
as the [first draw](DRAW.md). I expect zero differences because none of
these observations needs to repack the two separate characters into a
string. Any failure kills this prediction. Even success leaves untested
other operations, longer sequences and the rest of Julia.
