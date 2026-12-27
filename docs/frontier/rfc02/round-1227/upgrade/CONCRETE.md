# Compare dispatch in two worlds

[Changes.antt](src/Changes.antt) exports `changes D w v xs`. Give it one
`Defs` history, two prefix lengths and a list of calls. Each call is a list
of types with the function type first. [Example.antt](src/Example.antt)
shows the input and the expected rows for two additions.

The result keeps input order and repeats. Each row has the call, both
full answers from `julia.Choice.choose` and a reason. A method number is
the zero-based position of its addition among **all** events in this
history. The same number in two unrelated images need not mean the same
method. A world of length zero sees no methods.

| Before and after | Reason |
|---|---|
| Two different winning events | `another` |
| A winner or no method becomes ambiguous | `newly_ambiguous` |
| Ambiguity gives way to a winner or no method | `resolved` |
| Winner to no method | `lost` |
| No method to winner | `found` |
| Either side refuses, even twice for the same reason | `unknown` |

An equal pair of settled choices produces no row. An unknown row makes
no claim of change. Both reasons for refusal are available if both sides
refuse. Two ambiguous calls with different competitors still give the same
choice, `several`. The interface reports dispatch, without comparing bodies
or predicting invalidation of compiled code.

## Repeat the trial

Use Bash, Bun, AnTT with its Rattle checkout, and 64-bit Julia 1.14.0-rc2.
Set `EVAL_WORK` to an existing scratch directory. The scripts default to a
Rattle checkout next to this repository and the local installations in
`$HOME/.local`. Set `RATTLE` to the checkout and `ANTT` and `JULIA` to
the executables to use other locations. From this directory run

```sh
nice -n 19 ./concrete.sh
```

The script redraws the lots, regenerates both tables and compares them
with the files in [out](../out). [antt.sh](antt.sh) mounts the definition,
`redefine` and its dependency in scratch space. [predictions.ts](predictions.ts)
turns the normal form into tables and a temporary module `Checks.antt`.
The final AnTT check includes that module. Its equations check the order of
calls, decisions for every prefix and the exact rows for every adjacent
pair of nonempty prefixes. An empty change list is checked too.
To check just the permanent modules or print the predictions, use

```sh
./antt.sh check --no-cache src
./antt.sh nf --no-cache src/Lots.antt predictions
```

[Origin](src/Origin.antt) follows the position of each event through the
candidate scan and the winner test. If a method wins, `fit_one` at that
position reproduces the whole answer. [Single](src/Single.antt) uses
this to compare numbers without dropping changes in static parameters.
[Theorem](src/Theorem.antt) gives the two directions for lists, the
guarantee for refusals and the consequence of an empty list.

## Replay a witness

[example.jl](example.jl) prints the four pairs after each definition.
For any row of [CHANGES.tsv](CHANGES.tsv), pass its lot and call
to [witness.jl](witness.jl). The output gives every world in that lot.
For example, in the same shell with `JULIA` set as above, run

```sh
nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 example.jl
nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 witness.jl warm 0 II
nice -n 19 "$JULIA" -O1 --startup-file=no --threads=1 witness.jl fresh 6 SI
```

Omit both selectors to print the full table. Warm calls the same function
after each addition. Fresh creates a new function for each prefix.
Each method returns its event number. A `MethodError` for this call with
more than one matching method counts as ambiguous, following rc2's
`base/errorshow.jl` lines 274–285. No matches means no method.
[covered.jl](covered.jl) compares two ways of enumerating declarations in lot 6.

## What the tables cover

Lot 0 is the example. The code letters I, S and B mean `Int`, `String`
and `Bool`. A dash marks an unasked question. The [predictions](PREDICTIONS.tsv)
use `m0` for the first event, and so on. In the normal form zero means
no method, one means ambiguous, two means unknown and three plus the
event number means a winner.

[draw.ts](draw.ts) uses seed 3457424495 from `od -An -tu4 -N4 /dev/urandom`.
For each distinct ordered lot it draws one union pair, one diagonal
`where` method and one open `Vararg` tail. It draws zero to two ordinary
pairs without replacement and shuffles the result. This is a sample from
those pools. It says nothing about frequencies in packages.

[Sample.antt](src/Sample.antt) uses the declarations in `redefine.Model.store`.
The function is declaration 159, and `Integer` is 116 in `julia.SumImage`.
Methods need only their signatures here. The translation into these
types and the correspondence with Julia calls are trusted. The Julia
comparison observes the winning event, ambiguity or absence. It does
not inspect static parameter values. The input history must be supplied.
There is no check for a declaration that was left out.
