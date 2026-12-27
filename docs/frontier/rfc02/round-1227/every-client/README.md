# One overloaded call on two machines

The AnTT project checks the observable result of one file and a family of calls
to its methods. It uses the file session and IR evaluator specifications from
a fixed local Git commit and the Julia definition from this checkout. The
[earlier report](given/bridge.md) states the claims and their limits.
For the proof by induction on clients, see [the new project](all/README.md)
and [its report](REPORT.md). The two projects have separate image pins.

## Reproduce from the repository root

Use the local toolchains from [the desk rules](../RULES.md), Bun, Git, tar
and GNU coreutils. Set `EVAL_WORK` to an existing absolute scratch directory.
The shell scripts accept `ANTT`, `RATTLE`, `JULIA_RC1` and `JULIA_RC2` to
override their defaults. The exporter requires rc1. The reference script
uses both releases. Everything runs locally.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/reference.sh
nice -n 19 bash docs/frontier/rfc02/round-1227/every-client/check.sh
```

The second command prints the image directory and the AnTT project path.
To repeat just the proof, pass the absolute image directory as the sole
argument to `check.sh`. It checks the image digests, stages a new project,
and runs the following command there, with a 110 second timeout.

```sh
nice -n 19 antt check -j 2 --process-memory 4GiB --no-cache src
```

Large generated files stay under `EVAL_WORK`. [export.sh](export.sh) uses
the stock batch exporter twice. [calls.jl](calls.jl) defines the three
methods of interest, then a client called `t001`. The other export keeps the
first three lines and uses `t001() = via(false)`. There are no edits to
either image. [images.sha256](images.sha256) pins the pair. If an export
changes, inspect the new inputs and bindings before using new pins.

## What enters the checker

[stage.ts](stage.ts) needs commit
`512cc8b03a8a2ff81cb844e4fef67caceb0b9ff3` in the local Git object store.
It copies the spec bodies unchanged and checks EvalIr against the supplied
snapshot. It supplies the module tree and the AnTT types normally generated
by Rattle. It reuses the declaration reader in
`docs/frontier/rfc02/fast-paths/types.ts` and handles a few extra types
by inspection, following `melt-main/stage.ts`. The existing
`from-text/src/Open.antt` lists definitions to unfold. The extra missing-method
test comes from `evaluator/theorem/Claim.antt`. The definition tree is
`b3ba748c357b6cefdfed395c6c94019aa59b408c` at the desk baseline.

The stand-alone project checks theorems over these imports. In particular
it does not check the Rattle implementation, the generated type correspondence,
the image exporter or the real host. To ship this, import the actual generated
contracts from the very same revision. The native AnTT extensions for
numbers, characters and strings are part of the trust boundary.

## Read the proofs

- [File](src/File.antt) starts at the file session with the bytes of the
  declarations plus `t001()\n`. The staging script compares the literal
  with the export input. [Names](src/Names.antt) resolves the three Main
  names in both images. [Image](src/Image.antt) starts the definition at
  that client's call. Its trace is exact. No theorem reads the exporter's
  expected values. Translating between those starts remains external.
- [Bridge](src/Bridge.antt) keeps stream order, requires successful
  completion and shows a specific result. It also applies the definition's
  theorem about engines. [Collect](src/Collect.antt) joins any finite list
  of batches meeting the collecting contracts. The proof carries the
  binding state between steps. This excludes a host changing the file reply
  between steps. No runtime batches are supplied here.
- [Setup](src/Setup.antt) runs the declaration bytes alone. Its final client
  is a hand-written IR thunk with a literal argument. [Overload](src/Overload.antt)
  pairs the two call results. The integer is a natural number encoding bits.
  Restricting to words below 2^64 gives the Int64 claim. The 24 moves on
  this side bound the definition. The other side uses the CLI fuel.
- [Lookups](src/Lookups.antt) factors a move at `Calls.entered`. Each
  use of `ap` replaces exactly one lookup answer. Reduction must connect
  both ends to the actual run, including the moves between lookups.
  `Keys` fixes the event indices and empty static arguments in one world.
  `actual` supplies a witness. A different judge can answer other questions
  arbitrarily. This result is about calls to `pick` and `via`. Printing has
  further dependencies.
- [Single](src/Single.antt) exhibits a successful choice outside the
  original probe. [Guard](src/Guard.antt) restricts each judge by hand to
  a list of call signatures. Its numeric type identifiers are local to each
  pinned image. It handles only closed types without parameters. It does
  not learn the lists, establish completeness, or handle changes of world.
