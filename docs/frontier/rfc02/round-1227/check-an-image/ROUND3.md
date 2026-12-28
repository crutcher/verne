# One library certificate for 100 programs

**Ran** — Training on 50 programs covered **8,667 of 9,067 library
choices** in the other half. Yet only **8 of 50** held-out programs
needed no new facts. We added the missing facts, froze the library
again and checked images for **all 100** without relying on the
exporter's verdict. Five needed fresh exports. No program was replaced.

```sh
nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/run.sh --no-cache
```

**Read** — Round two's 395 of 403 measured *when* tickets were first
used (ROUND2.md, lines 3–7). Here we measure reuse. Take documentation
examples marked right in the old yardstick table. Exclude likely
definitions, imports and mutable setup by the source test in
`docs/frontier/rfc02/round-1227/check-an-image/round3/select.sh:6–17`. Sort by recorded moves then ID. Freeze
the first 100 before checking. Train on odd ranks. The command checks
the list. See [results.tsv](./round3/results.tsv) for each first
miss. This sample cannot estimate coverage of all 1,163.

## What travels between images

**Ran** — One `Base.Filesystem.unsafe_write` method had 80 event numbers,
including 202 in D0892 and 152 in D0263. Pin Julia's world before
installing the wrappers. Key an answer by the live tuple of dispatch
types including the receiver. Keep the winning Method, signature
variables, ordered static arguments, lowered code, arity, varargs flag
and slot names. Recheck the winners after installing the wrappers.
Each image must connect its own numbers to these objects. The reader
checks local declarations, bindings, executable statements and fixed
arguments each time. The certificate lives in one rc1 process.

**Ran** — 77,144 entries needed 18,156 choices and ten explicit invoke
fits. The 17,930 library choices reached 847 methods. Of 1,675 distinct
library questions, only 52 occurred everywhere. The held-out half added
287 shareable questions, 156 about familiar methods. After sealing,
the only local answers were the 100 entry points and two questions
about a variable created by D0701. Building and testing the certificate
took 30.6 seconds. The final Julia reading took 7.3 seconds. The whole
cold command took 11 min 4 s, including trace generation and proofs.

## What can be trusted

**Ran** — Despite correct output, D0080, D0084, D0965, D0987 and D0988
joined the variables of `Fix1` or `Fix2` to those of `Fix`. A fresh
export leaked the exporter's own driver. The command shows both faults.
The patches and failing programs in `docs/frontier/rfc02/round-1227/check-an-image/round3/repairs` also cover
closure numbering, double lowering, parser edition and lost warnings.
Only the patched single-entry `--isolated` mode separates discovery and
native execution. The independent reader checks the replacements.

**Proved** — All 100 generated `ProofD*.antt` modules checked from
source with zero holes. Each checks the label and guarded
replay through `World.antt` and `Replay.antt`. The definition returns
nothing and writes exactly the supplied fresh stdout bytes. A missing
ticket stops it. For 41 obsolete `Prelude.splat` bodies a second proof
gets the same result after removal. Use that copy as the checked image.

**Read** — Trust rc1, the source harness, Julia reader and proof
generator for the link to Julia. Trust AnTT with its native extensions
and the definition's primitives and host model. D0493, D0779 and D0849
also use a table adapter with four recomputed compiler answers.
The file on descriptor 1 models stdout. Native call traces may differ.
The claim excludes unseen inputs, debug metadata, foreign-call
conventions and full heap fidelity. See the
[reader's limits](./round3/README.md#what-remains-trusted).

**Guess** — Grow the checked body collection and ask Julia about new
dispatch tuples at a pinned world. Even 96% ticket reuse leaves a closed
list too brittle for everyday use.
