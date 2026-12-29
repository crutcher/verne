# The rulebook of Julia

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

What Julia 1.14 does where a reader of its manual could guess wrong. Each entry is one rule, a program that
shows it, and the place that the rule comes from. The verdict says how far you can rely on it:

| Verdict | Julia | Verne |
|---|---|---|
| *promised* | Its documentation or its tests say so. | The same. |
| *free* | Its documentation leaves the answer open, and says so. | One of the answers that Julia may give ([ADR 0008](../../adr/0008-fidelity-contract/README.md)). |
| *a bug* | It breaks a promise. The entry has the number of our issue. | What is right ([ADR 0001](../../adr/0001-fix-proven-julia-bugs/README.md)). |
| *open* | Nothing we found settles it, or two sources disagree. | The same as 1.14.0-rc2. |

The last line of a program is a comment with the right answer, and the answer of a Julia that gives another.
Without a second answer, 1.14.0-rc1 and 1.14.0-rc2 print the first one. 1.13 stands for 1.13.5, and "every version
since 1.10" for 1.10.11, 1.11.9, 1.12.6, 1.13.5 and both release candidates. After the verdict stands how exactly Verne has to match the output
([classes](../design/fidelity.md#the-classes-of-observables)), and what Verne does with the program today.

| Topic | promised | free | a bug | open | Verne answers |
|---|---|---|---|---|---|
| [Calls and methods](calls.md) | 2 | 0 | 1 | 2 | 3 of 5 |
| [Order of evaluation](order.md) | 3 | 1 | 0 | 1 | 3 of 5 |
| [Assignment](assignment.md) | 2 | 0 | 1 | 2 | 2 of 5 |
| [Loops, closures and cleanup](control.md) | 2 | 0 | 2 | 1 | 3 of 5 |
| [Numbers](numbers.md) | 3 | 1 | 1 | 0 | 3 of 5 |
| [Types and dispatch](types.md) | 2 | 1 | 2 | 0 | 1 of 5 |
| All | 14 | 3 | 7 | 6 | 15 of 30 |

Verne answers 15 of the 30 programs, and refuses the other 15: it stops with "not supported by verne
yet" and gives no answer. Each program is a conformance test
([answered](../../tests/conformance/run), [refused](../../tests/conformance/unsupported), named `rule_*`).

To add or change an entry, edit [the table](../../tools/typescript/lib/rules_table.ts) and run
`bun tools/typescript/src/rules.ts`, which prints these pages and the tests.
