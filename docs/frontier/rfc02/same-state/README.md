# Garbage and one Julia move

An engine can delete unreachable objects without published addresses, including cycles.
A fresh object starts in this class. Only a request for address digits pins it.
A placed integer remains an edge while it is reachable. Entries in the serial
table retain names, without keeping their objects alive.

## Check from scratch

On a fresh checkout, [check the definition](../definition/README.md) first to create its ignored project file.
Run `nice -n 19 ./check.sh` with Bun, AnTT and a Rattle checkout. Set
`RATTLE` and `ANTT` to override their locations and `EVAL_WORK` for scratch files.
The script prints the core of the definition and builds a fresh project in the directory it
reports. It checks the entire project with the cache disabled. AnTT trusts native
extensions for numbers, characters and strings, so `trust.clean` is false. To inspect
that field, run `nice -n 19 "$ANTT" report --no-cache -j 2 --process-memory 4GiB src`
in the fresh project. Checking only the local `src` directory leaves out the generated
certificates and [the final theorems](proofs/Whole.antt).

## What to keep

[Relation](src/Relation.antt) says how two states can differ. Choose a set of permitted
names. Include all roots, follow object types and cells, and reserve future names.
[Support](src/Support.antt) spells out the edges through values, code, definitions and
tasks. An interrupt may carry a reference, and so may a host's reply with the result of a
nested evaluation. Every other reply carries only data.
A waiting task also keeps what its question does not show: where a read puts its bytes, and
the binding that an import still has to make.
Everything outside the heap stays identical.

* `whole` preserves this relation and the host's view for any thread and permitted input.
  If the caller holds extra values, include them when choosing the set. [The lookup
  theorem](src/Heap.antt) `retained` takes this as an explicit premise.
* `collector` compares transcripts, views and endings for any finite [plan](src/Runs.antt)
  of sweeps. Before each move, supply an ordered heap and a closed mask that covers the
  remaining inputs. [Example](src/Example.antt) deletes a cycle during a write.
* `storage` permits omitting a discarded allocation while [advancing](src/Omit.antt)
  only its private name counter. `after_drop` preserves the relation under a common
  schedule. `after_ask` gives equal answers for every permitted later ticket.
  [Box](src/Box.antt) also compares particular runs that skip the counter increment.

## How the proof scales

The generator adapts the term experiment. It reads typed terms and builds a proof
alongside each expression. A function receives an argument and evidence that its names
are permitted. Applications pass both. Folds propagate that evidence to the branches.
A type variable's identifier gives no right to access the heap. AnTT checks the result
against the public functions. [Perform](src/Perform.antt) then needs one induction on
the verbs. [Move](src/Move.antt) handles scheduling and frame changes.

After a change of the definition, run the same command: the proof is written anew from it. If a data shape changes, run
`EVAL_WORK=RUN_DIRECTORY nice -n 19 bun gen/roots.ts` with the fresh directory
printed by `check.ts`. Review the changes to `Support.antt` and check again.
New kinds of recursion or verbs may need a new case in `gen`. The proof gives
no marking algorithm or rule for choosing when to run finalizers.
