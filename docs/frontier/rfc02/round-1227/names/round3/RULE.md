# Names in one page

A **place** is a module and a spelling. Named `using S: x` and `import S: x` both install aliases. Plain `using S` adds a provider. A world fixes a prefix of the event log. Keep four tables for it.

1. The last local binding at each place. A known absence contributes no binding. A binding is a constant with or without a value, a variable, a weak declaration, or an alias with its explicit-import bit.
2. A bit for each place ever marked as a known absence.
3. A bit for each exported place.
4. The ordered list of modules each module uses, including the marker for a partial image.

## Look up a place

Start at the requested place in visible mode. A forbidden place starts marked in both modes. Visit depth first. Skip a marked place in the current mode. Mark before descending. **Visible marks both modes. Suppressed marks only suppressed.**

- Follow a local alias, including any change of spelling, in the same mode. Any other local binding ends this branch. Offer it, except that a constant without a value counts only if reached through zero or more aliases alone.
- Without a local binding, a known absence suppresses missing-data notices for this whole branch. In visible mode record a notice if this module or any directly used module is partial, even a neighbor that exports nothing. Visit the real used modules exporting the spelling, in list order and with the resulting mode.

With no offer, distinguish a notice from an ordinary miss. Otherwise ignore notices. Compare constants by the definition’s value equality, variables by cell, weak declarations by cell, never across kinds. Disagreement gives a clash. On agreement keep the **first actual binding** and report its source only if every contributing place is the same. A world fixes a variable’s cell. Its contents can still change.

## Bring a name from S into T

Resolve both module paths before this rule. Stop on an incomplete-image answer for S. A missing or clashing S may still be imported. Ignore self-imports. Follow aliases to a terminal or a repeat. For the **route**, also include the unique source of a nonconstant success through plain use.

- A vacancy or weak declaration takes S. A strong local binding stays.
- An alias whose old target’s route contains T takes S. Otherwise require the two routes to intersect or the two lookups to yield equal valued constants. On failure leave the alias alone.
- On agreement take S, except in edition 1.13 keep the old target if S’s alias chain contains T or forbidding T destroys S’s success.

Taking or keeping preserves an existing explicit-import bit and sets it on explicit import. Append only an actual change. Keep diagnostics separately. This rule determines events and stops. It omits warning text and the owner of failed lookups.
