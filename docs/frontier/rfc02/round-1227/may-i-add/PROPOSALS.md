# Issues worth filing

## 1. A Markdown document can silently change a command's argument count

*Ran.* Inspect the argument list without executing the command.

```julia
using Markdown
doc = Markdown.parse("a\n\n---\n\nb")
`example $doc`.exec
```

1.13.5 gives one argument after the program name. 1.14.0-rc2 gives
three strings describing the block objects. An empty document changes
one empty argument to none. [Installing the two methods separately](./round3/markdown.jl)
reproduces the change in 1.13.5. Using `text = string(doc)` and interpolating
`$text` kept a single argument with identical text across releases on both inputs.
The caller already had an iteration test
(*read* 1.13.5 `base/cmd.jl:528–537`, `base/essentials.jl:1259–1261`).
The new methods are in rc2 `Markdown/src/parse/parse.jl:38–39`.

*Guess.* The missing decision concerns how a document should be passed
as text. Add cases for zero and several blocks to command conformance.
Offer explicit string conversion as migration advice. Close when the
intended argument vectors are specified and tested. If splitting is
intentional, document the compatibility change. This is a candidate for
review, with no evidence that the new behaviour violates a specification.

## 2. Show an author the downstream method that will become ambiguous

*Proved* for ordinary signatures in [resolution](./round3/src/Lib.antt#L121).
Whenever adding one method can turn a successful lookup into an ambiguity,
one can exhibit the loss with a single client method
requiring a client-owned concrete type. *Ran.* [A probe client](./round3/client.jl)
lost a direct `iterate(document, cursor)` call cold and warm. Requiring a document
in the first position kept its method. [The prototype](./round3/check.jl)
also accepts explicit caller questions. It cannot discover them itself.

*Guess.* Start with Julia's `hasmethod` and `applicable` in the definition.
During a caller's run, record the exact question, world, Boolean answer
and calling location. Replay both releases with the same input and
show the first changed answer beside the final output. Keep potential
clients separate from observed losses. Stop claiming a guarantee if an
accepted addition displaces an owned winner inside the stated fragment.
Drop alerts that cannot reproduce their witnesses.

## 3. Compare method domains before counting additions

*Ran.* One of nine complex controls is a false lead. 1.13.5 and rc2
already have the method with signature
`Tuple{typeof(*), AbstractMatrix, AbstractVector}` by Julia type equality.
*Read.* At `LinearAlgebra/src/matmul.jl:59–62` the 1.13.5 source
binds element types `T,S` explicitly and rc2 omits them.
The body changed too. A printed diff invents an addition while a
domain-only diff hides the body change.

*Guess.* Start the release inventory with two independent columns for
dispatch domain and implementation. Resolve names in both snapshots.
Retain an unknown when a type is absent or its parameters cannot be
aligned. Require one changed body and zero added domains
for this matrix case. Stop using domain equality alone for alignment
if it pairs methods with different specificity against a third method.

[Repeat the runs and proof checks](./round3/README.md). The named
stdlib paths are under the corresponding release's `share/julia/stdlib/v1.x`.
