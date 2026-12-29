# What does a macro see after an include?

Two decisions can come apart. Dispatch chooses whether a call reads
the file, forwards the request or runs a replacement. The spelling
at the call site can determine whether the enclosing computation sees
a newer definition afterwards. A nested expansion can perform work
without updating the outer expansion's saved view.

From the repository root with Bun, set `JULIA_RC2` to Julia 1.14.0-rc2,
`RATTLE` to the Rattle checkout and `ANTT` to the matching checker.
Use absolute paths.

```sh
nice -n 19 bun docs/frontier/rfc02/expansion-views/check.ts
```

[Expansion](src/Expansion.antt) proves that neither spelling alone
nor route alone predicts the complete trace. The [generator](generate.ts)
pairs each Julia program with a term in the model. The driver saves
the predictions in scratch before it starts Julia. It compares the
ordered events, including failures and their preceding output. A
missing row, a diagnostic or an unexpected end fails the check.

The short command checks the first 30 draws at seed 714001. Append
`--all` for 300. The longer run has 223 completions, 41 missing
macros and 36 missing includes. The model records selected binding
and expansion observations. It does not implement the whole expander
or predict arbitrary user methods.
