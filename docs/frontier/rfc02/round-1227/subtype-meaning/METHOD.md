# A finite test for open signatures

The question is whether every possible argument list accepted by one
signature is accepted by another. The method below handles one fragment.
It also gives small tests for proposals that go further.

## Inputs and meaning

Consider ordinary values with final concrete tags under abstract names.
Use a finite tree or forest with a generic probe for each open name.
The probe witnesses what must be true of an arbitrary child, including
a child declared later. A type in this model is a set of probes closed
under descent. On a finite tree, take the union of the names at the
highest selected nodes. This expresses any such set, including the
empty union. For a generic node this selects the entire cone. Treat a
distinguished fresh leaf as a new concrete name for this purpose.

An observation records an ordinary value by its concrete tag. It records
an invariant argument by its outer constructor and its parameter sets.
Use a constructor that actually permits these parameters. A zero-field
cell is convenient. A parameter can be empty even when the cell has an
instance. The input specifies which positions have which shapes.
A fixed tuple shape can be flattened if the patterns in question only
inspect those positions. A variable ranging over the whole nested tuple
would need a representation of tuple tags as well.

In the examples the occurrences of a bound variable have three effects.

* A covariant occurrence asks that the actual singleton be included in
  the variable. Choose one arm of each covariant union, independently
  at each position. The meaning is the union of all successful choices.
* A use inside an invariant parameter disables the diagonal rule, even
  if its alternative is unused. Record this before splitting. On the
  selected alternative the whole parameter expression must equal the
  observed parameter. An occurrence inside a union there need not by
  itself determine the variable.
* If a variable with a leaf lower bound is used at least twice on
  the selected covariant alternative and never occurs invariantly,
  it must be concrete. Require it to be included in the first singleton
  it contains. This leaves exactly one possible value for that variable.
  A bare bound between variables imposes a subset constraint. There
  is no invariant position just from writing the bound.

For example, the mixed call to B in `laws.jl` uses neither Ref arm.
T still occurs under Ref. So T can contain both tags. An interface
that takes only the sets of pairs for each fixed T loses exactly this
distinction. A binder can instead consume sets plus occurrence information.
The admission rule applies to the selected alternative as a whole. It must
give the same answer when the other side of a comparison happens to be Any.

After this translation an arm is a conjunction of inclusions between
finite unions of given sets and unknown sets. An unknown stands for
one existentially bound type. Use two inclusions for equality. Different
arms can use different witnesses. The same arm must serve an entire
observation. Bounds apply even to unused variables in this model.
Assume the binders denote types and the applications are well formed.

## What the checker decides

`Columns.antt` represents the known facts about one probe by a function
of the bit index. With n unknowns, the witness at a probe is an n-bit
mask. A term is a disjunction. Each constraint is an implication.
`bit` reads unused indices as false. A translator should check variable
indices against the width. `Heads.antt` uses only 0 and 1 at width two.

`Cover.antt` gives the meaning on one finite tree. A node has children
and following siblings. `Fits` asks for one simultaneous labeling of
every node. Each child mask must contain the parent mask. `Accept`
asks for one alternative and one such labeling. This is independent of
the implementation of `test`. In particular, testing a different
alternative per node would get the order of quantifiers wrong.

`test` discards the edges, then asks if some alternative has a satisfying
mask at each node. Here is why that is exact.

1. A labeling gives local masks immediately.
2. At an edge, OR the parent's entire bit vector into that of the child.
   This leaves the given child bits unchanged by the input order.
   Each union term on the merged vector evaluates to the OR of its two
   old values. If an implication holds on both vectors it still holds.
3. Start at the roots. Apply the step going down, using the updated
   parent each time. The resulting masks define downward closed types.

This uses only inclusion of unions. For instance, allowing an intersection
on the left would invalidate the OR argument. S and T could each be true
at only one of two probes, yet their intersection could become true
on the merged vector.

`Open.antt` defines a space by a fixed part with optional lists of fresh
leaf patterns at any depth. `World` permits any finite number of leaves,
with omissions, permutations and repetitions, drawn from those lists.
`Valid` checks the order premise on both fixed and optional columns.
The source translator must ensure that a list describes independent,
jointly realizable fresh leaves. A place for a named singleton cannot be
duplicated. The model makes no closed-world assumption about how many
new leaves will be declared.

For each left arm form one world. Keep all fixed probes. At each open
position add one copy of every listed column locally feasible for
that arm. A failed fixed probe means this arm is empty throughout
the space. Otherwise the OR argument supplies a whole left witness.
Every other world admitting that arm uses only columns present here.
A covering right arm on this world therefore covers every such world,
even if the labels it needs on the two trees differ. Conversely this
world is among the ones inclusion must cover. This gives the equivalence
in `decide`. The witness may depend on the argument list and world.

For a negative, `Certificate.antt` extracts a world and left labeling.
Each right arm gets one column in that world with no feasible mask.
A verifier can check just those obstructions using the finite mask
test. Dropping all optional leaves except the cited positions still
leaves the left labeling valid by restriction. Thus at most one optional
leaf per right arm is needed in addition to the fixed part. The extraction
keeps the full tree and identifies the positions. It does not prune it.

The last example of `laws.jl` illustrates the bound. With both generic
bits clear and only one new tag, P and Q must be comparable. With two
tags choose just the first for P and just the second for Q. Each defeats
one of the right alternatives. `Checks.antt` gives the one-tag test and
a two-tag refutation. More generally, for k parameters take the union
over j of the constraint that parameter j be included in the union of
the others. A failure requires a tag exclusive to each j. These k tags
must be distinct. This last family is a paper argument.

## A complete small interface

`Rows.antt` fixes the following observation space. There is a root R with
one named concrete child I and arbitrarily many other concrete children.
Observe two scalar arguments x and y below R, and a zero-field invariant
cell with parameter P below R. Its four given bits in order are the tag
of x, the tag of y, P, and I. Top in this interface denotes R.

There are five equality patterns of I and the two scalar tags. For each
pattern enumerate P on the distinguished probes. At a true generic bit P
is R. Otherwise P can take any subset of the distinguished leaves. On
the remaining fresh leaves only the P bit can vary. Hence two optional
patterns suffice. The full interface has 27 fixed cases, from
`(1+2) + 3(1+4) + (1+8)`. At a true generic bit the two optional
columns coincide. Repetition is harmless.

`Heads.antt` spells out the stored head convention. X, Y and P in
`Tuple{X,Y,Cell{P}}` can be unions of I, R, T and S. Bind T below R
and S either below R, below T, or between I and R. The invariant expression
is retained as a whole. Only the two ordinary slots split. The lists of
names use `root` for R and lower case for the other names.
`Subtype` is inclusion after this translation. `confirm` and `refute`
check the two possible answers by reduction. No assumption is made about
the pair generator, Julia's subtyping code or a search trace.

`pairs.ts` makes a second calculation. On a five-leaf tree it enumerates
all 32 subsets of the leaves plus the whole root, including the generic
probe. For each head it enumerates actual sets T and S in this domain,
tests bounds and the singleton restriction, then lists triples of
scalar tags and the resulting parameter. The tree has room for I, two
other scalar tags, and both remaining P patterns. Spare leaves can copy
the generic bits. The comparison uses the one tree only to predict
the statements in `Sample.antt`. AnTT checks them over all the worlds
of `Rows.antt`. A disagreement on any direction would prevent that file
from checking. The source-to-formula mapping still deserves review.

The generator draws eight pairs using xorshift32 from seed 540. Both
variables must occur in the input. Julia receives fresh definitions of R
(spelled Root), I, the other four leaves and Cell. It checks both
directions. For each predicted negative it also gets a separating tuple
and checks both tuple membership and direct method applicability.
Differences are printed for inspection. The comparison measures neither
a real workload nor the frequency of Julia defects.

### Why the stored head matters

The checker starts after Julia has constructed the type. It records
invariant occurrences before any further simplification. In particular
it must see any redundant invariant arm still present, as in the Ref
example. Taking raw source as input would make a different mistake.

In this draw, Julia reduces the slot `Union{T,S}` under `S<:T` to T
in heads 0, 9 and 12. `pairs.ts` predicts those reductions for the
sample. `shapes.jl` checks the binders, bounds and each union's members
in both the constructed tuple and the method signature, up to ordering.
An unused binder can vanish in the tuple expression. In the method
Julia retains it and warns for heads 0 and 9. In these two heads S
can always take bottom. Head 0 has one T slot after the change.
Head 9 mentions T invariantly.

Head 12 changes meaning. Each ordinary argument was written
`Union{T,S}`, with a last argument `Cell{S}` and bounds
`T<:Root,S<:T`. Applying the formula prematurely admits
`(I(),J(),Cell{I}())` by choosing S then T and setting S to I,
T to Root. Both stored slots are T. The diagonal rule now excludes
the mixed call. The program tests this argument list separately.
`Checks.antt` compares the two formulas in both directions.
Agreement on the eight pair comparisons alone would miss the problem.

## Static reads

`Least.antt` orders whole labelings by inclusion at every probe for each
variable. For a fixed successful arm, a candidate is least exactly if
each of its masks is least among the local solutions containing its
parent's bits. To see necessity, replace a mask by any such local
competitor. Extend that choice through its descendants with the OR
argument. The rest of the tree is untouched. Sufficiency follows by
induction, since any competitor must include the least parent's bits.

To look for a least witness, visit parents first. At each probe intersect
all feasible masks above the chosen parent and test that intersection.
If it fails, no mask there is least. A globally least witness would have
had to make all the same choices above this probe. This procedure assumes
the arm is feasible. It gives no order on different successful arms.
In particular a value at bottom need not mean that a method may read it.
Information about which variables were supplied by the arguments is
a separate requirement.

The `Box` case in `laws.jl` has one covariant alternative. The invariant
union must equal Int8. On the Int8 bit the two variables must satisfy
`S or T`. The solutions with just one true bit are incomparable, and
their intersection fails. Splitting the invariant union as if it were
another covariant choice would in general lose solutions, for instance
when two tags have to be supplied by different variables.

## Hand translations and limits

* In #540 the three singleton input columns of `three` simultaneously
  represent the three named tags and the three actual positions in
  the separating row. `three-in` gives the left labeling and `three-out`
  excludes every right arm. No names outside this row are needed.
* In #2743's second triple use the three scalar positions of
  `(x,y,(z,))`. The left arm requires x and z in T, y in S, S below T,
  and T below the tag of x. Thus y is in the same tag. `hidden-use`
  establishes coverage after ignoring the last position. It assumes
  the displayed fixed shape and ordinary tags. It does not account
  for every Julia value in a nested tuple.
* In #2757 the given columns are the two invariant parameters of any
  pair. `pair-cover` supplies the three variables in declaration order,
  namely top, the second parameter and the first parameter. The
  comparison does not depend on how the first parameter was formed.

The following proposals use additional laws. The bit checker does not
implement type classes or arbitrary nested binders.

1. Distinguish a direct call from a tuple value. A direct type argument
   carries the exact object and its runtime kind. Use the equivalence
   class for `Type{T}`, but retain object identity for `Core.TypeEgal{T}`.
   For a bare repeated variable compare the kinds of type arguments.
   Thus two equal objects at different kinds defeat the diagonal.
   Equating all type objects in a class would also lose exact static
   reads. A tuple passed as a single argument has only its ordinary tag
   for lookup.
2. In #2743's first triple, `Tuple{S} where {T,S<:T}` has every unary
   row by choosing T and S both Any. It has only unary rows. Hence its
   class is that of `Tuple{Any}`. Take U = Any inside the invariant
   `Type{Tuple{U}}` target. This predicts a hit for both spellings.
3. In `history.jl` and `given/lost-yes.jl`, the bare A alternative
   alone covers every unary row of the left parameter, and the other
   alternatives add no other arity. On the right A is invariant and
   can take Any. The parameter then denotes the same unary class.
   Class inclusion from an exact object into `Type`, or equality of
   parameters inside `Ref`, gives yes. This uses admissibility of
   Any there. The unrestricted rule that a family contains every
   syntactic instantiation fails on the redundant-arm example.
4. The earlier vector example in `given/issues/1142.md` needs the
   entire set of allowed vectors as the witness S. A unary product
   distributes over that union. There is no corresponding distribution
   through an invariant vector parameter.

The tree model has no variable-length tails, recursive declarations,
length parameters, uninhabited field analysis, general bounds containing
binders, or observation of hidden object identities. It is a reference
test on an explicitly represented slice. It neither selects the most
specific method nor implements method caching. In particular a failed
translation should return unknown. It must not become evidence of a miss.

## Trying a repair

Start by adapting `shapes.jl` to export the stored tuple and bound
expressions. Use the same format for a reader of Verne's open store.
Resolve binders by scope and preserve the complete invariant arguments.
Check that both engines supplied the same input to the rule. A change
during type construction deserves a separate test, as head 12 shows.

For a matching input, compare the two inclusions. On a disagreement
keep the original signatures, the selected left alternative, the
invariant parameter sets and one failed column for each right
alternative. Instantiate the fresh tags as distinct zero-field types.
Test the resulting tuple's two memberships and the two direct calls
with separate method tables. A method body that ignores static slots
tests admission. A body that reads a slot tests a different property.
If the discrepancy occurs only after caching, repeat in clean
processes with each construction order.

There is a specific hazard in sharing the existing occurrence test.
`crates/verne/types/specs/GSets.antt:81–102` counts occurrences in bounds as
invariant. `GSearch.antt:343–351` has a separate guard for the bare-bound case.
The proposed fragment instead checks the selected ordinary positions
and the invariant parameters in the stored head. Reconcile those
meanings before transporting any proof to Verne.
