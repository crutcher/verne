# What names mean, compared with 1.14.0-rc2

The rule is [Globals.antt](../definition/src/Globals.antt), and files are loaded by [Loading.antt](../definition/src/Loading.antt), which asks
that rule. Where they answer otherwise than rc2, on purpose, is in [DEPARTURES.md](DEPARTURES.md). Each command lets the definition answer
first and saves it. Then Julia is asked, with `--depwarn=error`.

| Command | Programs |
|---|---|
| `bun graphs.ts PHASE names 0 15000`, the phases being `predict`, `compare`, `settle` and `summary`, in turn | graphs of modules |
| the same with `circles 0 4000` | graphs with explicit circles, in both editions |
| the same with `long 0 720` | routes of imports through 12 to 23 relays, longer than the 20 places that the definition looks at |
| `bun ages-run.ts predict`, then `compare` | 1,445 about world ages |
| `bun loading.ts predict loading`, then `compare loading` | 3,700 sets of files, with both lowerers |
| `PADDED=1 bun loading.ts compare loading`, before the plain `compare` | the test for number 8 of the departures |
| the same with `files` or `issue` | 1,000 sets with a file that stops half way inside a `try`, 1,000 with circles of imports through files, and the program of crutcher/verne#3087 |
| `EDITION=14` with any of the last three | the programs of `loading` and `issue` in edition 1.14 instead of 1.13. Those of `files` have their own |

`WORK` is a folder for large temporary files and `CORES` the number of processes. `REPAIRED` is a Julia with the repair of number 6: the
condition at `src/module.c:1546` also accepts `PARTITION_KIND_DECLARED`. [project.ts](project.ts) says how AnTT and Julia are found.

[Caught.antt](src/Caught.antt) proves the answer of crutcher/verne#3087 on the definition itself, with the file's code from the host.

Not covered: `public`, the list of used modules in an older world, and lowering, since the programs reach the definition as terms.
