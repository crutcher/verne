# A question about optional arguments

`survey.ts` asks whether a local rename can affect method selection. It uses
the two call shapes in `src/Defaults.antt`. It prints a distinguishing pair
before it consults any Julia executable. The files in `given/` are inputs.

## Reproduce the survey

Start in `docs/frontier/rfc02/round-1227/programs-that-agree`. With just Bun you can print the fixed Julia inputs.
The survey also generates a separate pair from the machine's results.

```sh
nice -n 19 bun survey.ts --source
```

For the proof and the survey use AnTT from toolchain `3237c149`. The paths
in `antt-project.json` point to the local libraries and a sibling checkout of
RFC 02. The `julia` mount must point to `docs/frontier/rfc02/definition` in
a clean copy of revision `3933e3bbf12792e74e201196293b5445e3686f04`.
Adjust those paths if your checkouts live elsewhere. The script checks the
revision and the status of the definition sources.

```sh
export ANTT=antt
nice -n 19 timeout 105s "$ANTT" check -j 2 --process-memory 4GiB src
nice -n 19 bun survey.ts
nice -n 19 bun survey.ts /opt/julia-1.14.0-rc{1,2}/bin/julia
```

The last command uses Bash brace expansion. Any executable paths after the
script name are tried in order. The script uses `-O1 --startup-file=no --threads=1`.
It checks the proof file again with `--no-advice`, trusting cached dependencies
and the configured native extensions. It reads `matrix` and, for comparison
runs, `bodies` using `antt nf`. A change in normal form notation may require
a change in the reader.

## Read the output

* A table number is the sum of 1 for the extra unary method and 2 for the
  extra binary method. Zero means neither. Calls within a table are
  `f()`, `f(1)`, `f(1,1)`, in that order.
* `U@1` asks for the result with local `U` and the unary rival. `equal@1`
  asks whether the results with locals `U` and `T` agree. For equality,
  1 means yes. A line groups questions that separate the same profiles.
  The digits show the first question's answer on each profile.
* In the first survey, in order, the next call has arities
  `(2,2)`, `(1,2)`, `(2,1)`, `(1,1)` for locals `(U,T)`.
  Each choice holds across tables. The second survey imposes equality.
  The third lets the choices vary by table and merges identical output
  vectors. All three surveys are independent of the measured Julia versions.
* The script first runs the generated pair. It also runs the neighbouring
  open entry and a variation called `Rebind`. That variation leaves the
  finite family by assigning to an earlier parameter in a default. These
  two extra observations do not constrain the survey.
* The experiment then puts a fresh `f` in each module. It checks that the
  two measured results on the selected probe reproduce the generated pair.
  It compares each instruction list with the corresponding AnTT body.
  It identifies the zero-argument wrapper from its code, checks for a fixed
  route per spelling, and compares the printed integers with that route's
  row. A difference or an unknown instruction stops the comparison.

## Boundary

The images use the type declarations and module list of RFC 02's
`LengthImage`, a fresh function type, and only the methods of this experiment.
`table` checks the return formula used by the generator against the machine.
`recover` decodes a route from one return. `suffices` uses this to lift one
equality to all twelve contexts.

The Julia instruction printer covers only the forms used here. It preserves
slot and statement numbers but omits local names and source locations.
Signatures and image metadata are supplied by hand. The comparison does
not verify the translation from source or the Julia compiler. It does not
run Verne. Neither the proof nor the script chooses the language policy.
The scope of each authority needs human review. The script makes no attempt
to translate the verdict ledger into laws.
