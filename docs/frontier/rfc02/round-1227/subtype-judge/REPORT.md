# How many slots can expose a bad binding?

**One tuple, one binding.** Three copies of the same union can supply
three different values. A shared variable has to work for all three.
*Proved* in the set model, even one variable can require arbitrarily
many slots to expose a failure. *Ran* in Julia rc2, moving a Boolean
together with its formal parameter changed which method ran.

## Meaning on one page

*Guess* (proposed definition). A closed signature denotes possible
argument lists. Keep what the signature can observe. A primitive exposes
its tag. A tuple exposes its members in order. A union permits either
arm independently at each occurrence. A final `Vararg{E}` permits any
finite number of E's, including zero.

A `Val{M}` or `Vector{M}` exposes the **whole** parameter M. A type
argument matching `Type{M}` exposes the type it denotes, up to equality.
Where a signature also inspects representation tags, that observation
alone is insufficient.

A `where` means union over assignments satisfying inclusive bounds in
binder order. Inner bounds may mention outer choices. For each assignment
and choice of arms, count selected bare uses of each variable. Two or
more require a concrete type, unless an invariant occurrence exists
**anywhere** in the body or the declared lower bound already spans
multiple leaves. Evaluate that bound under the outer assignment.
Bound tests do not add body uses.

**Yes** iff every list admitted by A is admitted by B. B can choose its
own assignment for each list. **No** has a list in A outside B.
**Open** means the judge lacks an exact observation, supported form or
enough resources. It says nothing about inclusion.

*Read.* The basis is rc1 `doc/src/devdocs/types.md` 6–24, 63–74,
274–287, 343–374 and 405–422, `doc/src/manual/types.md` 979–983,
1032–1037 and 1135–1148, and `src/subtype.c` 1472–1492 and 2004–2030.
See rc2 `share/julia/test/subtype.jl` 126–142 and 3587–3609 for bounds
and type objects.

*Read.* [The judge](./fit.ts) lines 3–120 restrict this to flat
tuples over five primitive leaves. Each variable has a finite upper
bound. Every subset is expressible as a union, including bottom.
One row is one assignment. A nonconcrete choice subject to the
diagonal rule gets one use. Lines 125–179 keep all surviving rows
and used bits after each prefix. Follow every possible left letter.
The first node where only A may end gives a shortest witness. A
revisited pair adds no obligation. The printed graph certifies a yes
even for an infinite tail.

## A sharp limit on repeated comparisons

*Proved.* [Omitted.antt](./src/Omitted.antt), `shorter` and
`full`. Let U have n distinct inhabited leaves. Write V(X) for `Val{X}`.
Each left slot permits every V(U ∖ {i}). Each right slot permits every
V(T ∪ (U ∖ {i,j})) with i distinct from j. One T below U wraps
the entire tuple.

Every shorter word misses a label k. Set T to the singleton k.
For each label i choose the pair i,k. But listing all n labels
forces T into their empty intersection. Each arm then lacks two
leaves. No arm works. The alphabet and the number of arms grow.
No cutoff based only on binder count can work.

*Proved.* [Clipping.antt](./src/Clipping.antt), `bounded_test`.
For a homogeneous unbounded tail without a prefix, keep up to **d+1
copies per distinct observation** if each right row has at most d
single-use variables. Deletion preserves a left match. Among d+1
copies one must use a reusable arm. It covers every extra copy with
the same row. With only invariant variables one copy of each suffices.
Both proofs cover abstract models. The translation, judge and Julia
implementation remain outside them.

## Evidence in Julia 1.14.0-rc2

*Ran.* From the root, `nice -n 19 sh docs/frontier/rfc02/round-1227/subtype-judge/check.sh`. AnTT checked
18 declarations without holes or cache. Eight judge tests passed.
[run.ts](./run.ts) 6–15 starts a fresh process for each question
with `-O1 --startup-file=no --threads=1`.

*Ran.* Let a,b,c be Int8,Int16,Int32. U is their union. Write + for
union and brackets for slot alternatives. Repeat each slot three
times. Bind variables outside. All three pairs gave `A <: B` true,
`x isa A` true and `x isa B` false.

| Left slot | Right slot | Witness x and exclusion |
|---|---|---|
| [V(a), V(a+b), V(U)] | [V(T), V(S)], a ≤ T ≤ S ≤ U | Instantiate the three left labels in order. Two parameters cannot name three labels. |
| [V(b+c), V(a+c), V(a+b)] | [V(T+a), V(T+b), V(T+c)], T ≤ U | Instantiate all three. This is the proved family at n=3. |
| [a,b,c] | [T,S], T,S ≤ U | Three typed zeros. One variable must repeat and cannot cover two tags. |

*Read.* rc2 `share/julia/base/essentials.jl` 1199–1203 supplies every
`Val{M}()`. The exclusions are independent of `isa`, which itself uses
subtyping in rc1 `src/subtype.c` 4377–4379. Lines 2249–2272 and
2413–2421 there skip repeated work after two copies. *Guess.* This
explains the rc2 pattern.

*Ran.* [pairs.ts](./pairs.ts) 41–89, seed 27122026, gave 144
distinct pairs. There were 52 shared yes, 83 shared no and nine
Julia-only yes. All nine came from the 48 repeated-slot draws.
Each witness needed three distinct invariant labels. B offered two.
Four separated by `isa` and five by exact dispatch keys for type
arguments. The other groups varied mixed slots and invariant unions
with nested bounds. This was a targeted sample.

*Ran.* Three surprises in `run.ts` 53–85.

- Julia refused `(Tuple{T,T} where a<:T<:U) <: Tuple{a,a}`. Only a
  can be a concrete supertype of a. Of nine tag pairs Julia admitted
  just (a,a).
- Give T and S bounds a through a+b. Call a method on three T+S
  slots and a Bool with three b zeros and false. It beats the fallback.
  Swap the last two slots and arguments. The fallback wins. Even
  `isa` flips. Both should fail since each variable can take b only once.
- Outside the judge, set `P=Tuple{Int8}`, `Q=Tuple{S} where S<:Int8`.
  The exact dispatch key for (P,Q) fits `Tuple{Type{P},Type{P}}`, which
  fits `Tuple{T,T} where T`, yet the key fails the latter. Actual method
  applicability agrees with the key. Tuple `isa` rejects even the first.

*Guess.* Next, test clipping as a replacement for the repeated-tail
shortcut. Preserve type-object identities when extending observations
to kinds. Leave open hierarchies undecided.
