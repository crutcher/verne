# One reimport across the depth limit

## Reproduce

From the worktree root on this machine, run one command.

```sh
nice -n 19 taskset -c 17 timeout -k 2s 115s /opt/julia-1.14.0-rc2/bin/julia -O1 --startup-file=no --threads=1 --depwarn=error docs/frontier/rfc02/round-1227/names/round2/replay.jl
```

Expect four rows of four ones, then AnTT accepting both proof files with zero holes. The checker runs serially without the cache. The project mounts point at this checkout, the first round’s proof library and the local tools.

## What is compared

[replay.jl](replay.jl) runs the installed `ReimportSource` test unchanged. It then takes the setup and clients from the same file. For the clients alone, their parent supplies a relay as Source. The second import still goes through Reexporter to the original Source. After both imports the last relay switches to Other, whose value changes from 1 to 2. The script checks the relay value, each client’s edition and immediate source, then the four functions.

[Replay](src/Replay.antt) starts with the module numbers fixed. It follows the operations on `a` for one of the clients, universally quantified over the two import flags and edition flag. The four clients do not refer to each other. The proof supplies no other names, loader, compiled functions or translation from syntax.

- `at18` and `at19` use the original rows throughout. The pair records the warning from the second client request and the final integer. They require normal completion of every step.
- `control19`, `oneMore` and `retry19` replace only that request with a comparison using round one’s [choose](../src/Decisions.antt) and [write](../src/Row.antt). Return the old lookup instead of warning text. The three lookups use 20 steps, 21 steps and the new search. The results include the successful source, module 0.
- `watched19` and `immediate19` insert a read of the client’s name just before or just after the second request. Both stop.

[Visits](src/Visits.antt) compares the search policies in [KILL.md](KILL.md). The list of seen places passes between siblings. The mode says whether a notice about missing data can escape to the caller. A known miss blocks it for descendants. In `stronger`, an unblocked visit marks both lists. The recursion guard uses twice the event count plus one. The proofs concern specific searches. They establish neither a general bound nor equivalence for all histories. Failed searches omit the diagnostic owner. No shipped code changes.
