# Names in one page

A **place** is a module and a spelling. Each world selects a prefix of the event log. Keep four tables for it.

1. The last real local binding at each place. It may be a constant with or without a value, a variable, a weak declaration or an alias with its explicit-import bit. Named `using S: x` and `import S: x` both install aliases.
2. One bit per place ever marked as a known absence. This marker leaves the binding alone.
3. One bit per exported place.
4. The ordered list of modules each module uses, including the partial-image marker. Plain `using S` adds a provider.

## Look up a place

Visit depth first, starting visible. A forbidden place starts marked in both modes. Skip a marked place in the current mode. Mark before descending. **Visible marks both modes. Suppressed marks only suppressed.**

- Follow a local alias, including any change of spelling, in the same mode. Any other local binding ends this branch. Offer it, except that a constant without a value counts only on a path consisting entirely of aliases, possibly empty.
- Without a binding, switch to suppressed for this branch if absence is known. If still visible, record a notice when this module or any direct provider is partial, even one exporting nothing. Visit the real providers exporting the spelling, in list order, in the resulting mode.

With no offers, distinguish a missing-data notice from an ordinary miss. Otherwise ignore notices. Compare valued constants by value, variables by cell and weak declarations by cell. Different kinds disagree. Disagreement gives a clash. Otherwise keep the **first actual binding**, naming its source only when all offers come from the same place. A world fixes a variable’s cell. Its contents can still change.

## Bring place S into place T

Resolve module paths first. Stop on a missing-data answer for S. A missing or clashing name may still be imported. Ignore self-imports. A chain starts at its place and follows aliases to a terminal or repeat. A route adds the unique source, if any, of a nonconstant success through plain use.

- A vacancy or weak declaration takes S. A strong local binding stays.
- An alias whose old target’s route contains T takes S. Otherwise require the routes from T and S to intersect or both lookups to yield equal valued constants. On failure leave the alias untouched.
- On agreement take S, except in edition 1.13 keep the old target if S’s chain contains T or forbidding T destroys S’s success.

Taking or keeping preserves an existing explicit-import bit and sets it on explicit import. Append only an actual change. Separate warning text and the owner of failed lookups.

**For reuse outside the image’s original workload**, first confirm missing facts at partial modules. This additional check is described in [Ask](src/Ask.antt).
