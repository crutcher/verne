# Checking one new method

From the repository root on the desk machine, run

```sh
nice -n 19 taskset -c 19 bun docs/frontier/rfc02/round-1227/may-i-add/round3/run.ts
```

Use another permitted CPU if needed. The script needs Bun, the four Julia
releases in `~/.local/opt`, AnTT at the desk path and `EVAL_WORK` for scratch
space. It reads the frozen draw, loads each library in its own release,
recomputes [the table](results.tsv) and checks it byte for byte. It runs
the command, client and finite examples, then checks AnTT without cache
reads. During development `--warm` allows AnTT cache reads.

To repeat the inventory too, append `inventory` to the command above.
It writes fresh inventories to `$EVAL_WORK/three` and compares the plain
draw with [the original](draw/). The complex controls can contain generated
names. They exercise refusal, and are not evidence of a new method.
[PLAN.md](PLAN.md) records the choices and failure conditions before
each comparison. See [the report](../ROUND3.md) for the conclusions.

## Try a proposal in an existing library

Use a fresh Julia process. In 1.13.5, from the root, for instance

```julia
import Markdown
include("docs/frontier/rfc02/round-1227/may-i-add/round3/check.jl")
r = Tuple{Markdown.MD}
Edit.check(iterate, r)
Edit.check(iterate, r; watch=[(:applicable, r, "command arguments")])
Edit.check(iterate, Tuple{Markdown.MD, Any})
```

The first query asks whether a method requiring a fresh client-owned
concrete type could lose dispatch. The second also protects the answer
seen by the command builder. The third asks for the effect of adding
the continuation method alone. Use `:winner` to protect the exact
selection at a concrete argument tuple. Supply questions for this
generic only. The caller label identifies the question for the human
reader. Questions are supplied by hand. The tool does not find them.

The checker walks the current method table and compares it with
`methods(f)`. It creates fresh subtypes and generics, advancing Julia's
world counter. It leaves the subject generic alone. Do not run alongside
method edits. The historical driver also supports withholding a row
by identity. It never deletes one. In the isolated demonstrations
`markdown.jl` and `client.jl`, real new methods are installed in memory
in short-lived processes. No Julia installation is patched.

## Reading a result

- **result** combines **owned** with the caller's registered questions.
  The release table registers only the command builder's question on
  `iterate`. The examples with a cursor and a date supply other questions.
- **owned** protects winners requiring at least one fresh concrete
  argument type owned by the client. In the nominal model this is
  equivalent to keeping successful lookups unambiguous for all clients.
  **closed** means no such slot can
  match. **forced** means the other slots are already narrow enough.
- **everyone** allows even client signatures that name no client type.
  It protects every previous winner. Missing and ambiguous calls may
  become possible. **applicability** separately shows the change at
  the representative call with no extra client row.
- **break** names a concrete argument tuple and the previous winning
  signature. Use X followed by position number for a new direct child
  of that argument type in the addition. Supply the indicated method
  if it does not already exist. The checker replays matching signatures
  on fresh Julia functions, asking `hasmethod` and `which`. A witness
  concerns dispatch. It need not be a call that a real client made.
  For a registered question the explanation names the caller instead.
- **?** means the checker cannot certify this edit. Read the reason.
  **first** adds the method to the earlier snapshot where the names
  resolve. **last** adds it to the later snapshot with the one row
  withheld. Neither is a comparison of whole programs.

## Trust boundary

[The proof](src/Lib.antt) uses pointwise order. A winner matches and
is below every matching signature. At a representative call q, every
old match must cover the proposed row r. The intersection m of those
old matches is taken slot by slot. For ordinary names under single
inheritance, a fresh direct child of each abstract slot and the existing
type in each concrete slot have the required property. An owner leaf
that can match r already lies below r in that slot. These are premises
of the proof. It does not certify the table walk, subtype and overlap
operations, Julia's ordering, the extraction or the implementation.

The implementation accepts one to four ordinary positional arguments.
Do not extrapolate to unions, type objects, variable arity, keywords,
generated or parametric methods, invocation at a chosen world or changes
of method body. It declines a complex match at the representative and
withholds a positive order verdict on complex overlaps. A concrete
witness needs only its matching rows. The closed-slot exclusion needs
no ordering assumption. The finite test searches for both a losing client
and an unrestricted ambiguity independently of the intersection calculation.
A safe result gives no whole-program behavioural guarantee.

The equivalence needs the whole set of calls. For instance, restrict
attention to calls with first argument Int64. A library method
`(Int64, Any)` and an addition `(Any, Integer)` cross on two integers
when the first is Int64. In this restricted set a winning client must
itself require Int64 to beat the old method. Its owned leaf must be in
the second position. When the addition applies, that leaf lies below
Integer. Every such client winner survives here even though the old
library winner on two Int64 arguments can become ambiguous. The
fresh-child construction needs freedom to change the first argument.
