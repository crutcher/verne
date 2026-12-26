# Speed of the complete evaluator

**Ran** the [ten prefixes](../own/README.md) on the normal driver.
The version with method replay uses **3,561 µs of CPU per move** over
851 moves. Its median elapsed time is 5,768 µs. Three passes include
loading, observation and printing. CPU time is user plus system time.
These are short runs on a shared machine. See [each family](FAMILIES.tsv)
and [every stage with proof lines](STAGES.tsv).

| Measured stage | Machine ticks | CPU µs per move |
|---|---:|---:|
| [Before](BEFORE.tsv) | 825,899,894 | 17,485 |
| Native list index | 601,358,839 | 13,561 |
| Map lookup | 488,380,087 | 11,539 |
| Name and event lookups included | 265,555,307 | 6,745 |
| Method filter included | 104,974,867 | 3,079 |
| [With replay](AFTER.tsv) | 104,402,342 | 3,561 |

**Proved** in the [evaluator](../../docs/frontier/rfc02/one-evaluator)
at `193c53cc1`. The port is `243353335`. The trial rule in
`terms/src/Fast.antt` handles an arbitrary result relation and stack.
The native laws justify successful answers. Refusal enters the old code.
`machine/src/Cache.antt` proves the cost and result of a replay above
any continuation. `src/lib.rt` and `prefix/src/lib.rt` implement these
rules. The generated project admitted all 5,565 declarations. The
statements of `gen/Talk.antt` are unchanged.

**Ran** two direct rc1 passes on all 1,163 inputs. Export, reference
evaluation and complete proved runs continue. C188 agrees with the wrapped
image, but direct rc1 also emits a soft-scope warning. The comparison
retains it.

**Ran** one cache hit on the ten prefixes. Method candidate selection
and writing types still cost most. **Guess** that the expense of executing
all the smaller functions on pairs and closures will limit further gains.
A single fast primitive can remove many ticks and save little elapsed time.
