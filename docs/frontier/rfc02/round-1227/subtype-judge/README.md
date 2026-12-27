# Tuple inclusion

To check both proofs, run the local tests and repeat the comparisons
from the repository root, use `nice -n 19 sh docs/frontier/rfc02/round-1227/subtype-judge/check.sh`. The script
uses the AnTT binary and mounts for this machine. `ANTT` selects another
binary.

For just the comparisons, run from this directory. Bun and Julia 1.14 rc2 suffice. Set `JULIA` to
override the local path. The driver starts one fresh process per question.

```sh
nice -n 19 bun run.ts
```

An optional count selects the length of the seeded sample. Use zero for
the examples alone. For a single question, quote both signatures.

```sh
nice -n 19 bun fit.ts 'Tuple{Vararg{Union{Int8,Int16}}}' \
  'Tuple{Vararg{T}} where T<:Union{Int8,Int16}'
```

The judge accepts a flat `Tuple` with optional final `Vararg{E}`.
Each slot is a primitive leaf, a variable, `Val{M}`, `Vector{M}`,
`Type{M}` or a union of slots. A mask M is a leaf, an earlier bound
variable or a union of masks. The leaves are Bool, Int8, Int16, Int32
and UInt8. Write top-level binders as `where {T<:M,T<:S<:M}` or
`where S<:M where T<:M`. Use distinct single capital letters. Bounds
are inclusive. An omitted lower bound is `Union{}`.

Each row gives one allowed assignment to every variable. Its state
records the row number, the number of fixed slots consumed and a bit
mask of restricted variables used. The tail loops. Each edge is one
representative argument. Keep all transitions with that label. A
certificate starts at node zero. Check the edges for all left letters.
At each reachable node where A may end, B must also be able to end.
A failure includes a shortest word reaching a violating node.

Type objects represent equality classes here. The fragment cannot
observe their representation tags. For a tuple containing such objects
the driver tests the subtyping of its exact dispatch key using
`Core.TypeEgal`. For ordinary values it uses `isa` directly. Neither is
an independent proof. The judge itself calls neither.

This is a model of signatures, with explicit bounds and finite leaves.
It cannot decide arbitrary Julia syntax, open abstract hierarchies,
representation kinds, value parameters, length variables or recursion.

## Check the general construction

```sh
nice -n 19 antt check --no-cache -j 2 --process-memory 4GiB src
```

In `src/Omitted.antt`, a word of length m selects one omitted index in
each of m slots. `Match` is equality of leaf sets under an invariant
constructor. `Fits` shares one subset across the word. `shorter` covers
all shorter words, including duplicates. `full` rejects the identity word.
The theorem concerns the set model. It does not verify the parser,
the TypeScript program or the Julia implementation.

In `src/Clipping.antt`, each row has reusable arms and up to d tickets
for single uses. A ticket names its owner, so two occurrences cannot use
the same ticket. The theorem `bounded_test` reduces inclusion of two
homogeneous unbounded tails to words with at most d+1 copies of each
letter, using the right side's d. It assumes there are no order constraints
and no required prefix. The judge follows all reachable states,
so it also handles fixed lengths and prefixes.

## Reading the comparisons

The fixed examples cover a chain of three labels, two diagonal variables,
one shared invariant variable, and a concrete lower bound. The default
sample uses seed 27122026. Each consecutive group of three draws varies
a mixed tuple, an invariant union, then a repeated slot. In the first two,
both signatures use the same slot pattern with an optional mutation and
separately drawn bounds. The last group compares ground labels to two
bound parameters. Counts describe the sample only. Every random disagreement
includes its pair. Run `fit.ts` on that pair for the full certificate.

The last controls test all nine pairs of integer tags for the concrete
lower bound. They also move a Boolean argument and its parameter together,
then compare two spellings of a type object. Only the last control uses
unbounded type variables outside the judge.

For a direct check of the dependent lower bound case, use these shell
variables in this directory. The judge prints a state graph with the
witness. Julia receives each of the three questions separately.

```sh
U='Union{Int8,Int16,Int32}'
L="Union{Val{Int8},Val{Union{Int8,Int16}},Val{$U}}"
R='Union{Val{T},Val{S}}'
A="Tuple{$L,$L,$L}"
B="(Tuple{$R,$R,$R} where {Int8<:T<:$U,T<:S<:$U})"
x="(Val{Int8}(),Val{Union{Int8,Int16}}(),Val{$U}())"
nice -n 19 bun fit.ts "$A" "Tuple{$R,$R,$R} where {Int8<:T<:$U,T<:S<:$U}"
for q in "$A <: $B" "$x isa $A" "$x isa $B"
do
    nice -n 19 "${JULIA:-/opt/julia-1.14.0-rc2/bin/julia}" \
        -O1 --startup-file=no --threads=1 -e "println($q)"
done
```
