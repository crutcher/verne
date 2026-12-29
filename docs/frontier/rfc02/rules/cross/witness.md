# Twenty reductions and controls

The [driver](README.md#reduced-programs) compares the same input bytes
on 64-bit Julia 1.14.0-rc2 and Verne at fe5930a49. The source route uses
the Verne lowerer in the checkout and an rc1 library sample. Replay
starts with rc2's lowering. Only the source column requires an equality
checked by AnTT. Outputs omit one trailing newline. A stop has no verdict,
even when the program printed something before the stop.

| Program | Source | Replay | rc2 | Verne recursion | Verne machine |
|---|---|---|---|---|---|
| chain | stop refused_form | `true` | `true` | stop unsupported | stop unsupported |
| fixed_chain | stop refused_form | `false` | `false` | stop unsupported | stop unsupported |
| tail_store | stop refused_form | `21` | `21` | stop R1017 | stop R1017 |
| splat_store | stop refused_form | `312` | `312` | `31` stop R1017 | `31` stop R1017 |
| fixed_store | `123` | `123` | `123` | `1` stop R1017 | `1` stop R1017 |
| splat_read | stop missing_row | `[21, 20]` | `[21, 20]` | stop R4119 | stop R4119 |
| fixed_read | stop missing_row | `[10, 21]` | `[10, 21]` | stop R4119 | stop R4119 |
| selected | stop missing_row | `[3]` | `[3]` | stop R4119 | stop R4119 |
| selected_loop | stop missing_row | `[1]` | `[1]` | stop R4119 | stop R4119 |
| invalid_names | `false` | `false` | `true` | `false` | `false` |
| used_names | `false` | `false` | `false` | stop R2500 | stop R2500 |
| empty_zip | stop refused_definition | `-9223372036854775808` | `-9223372036854775808` | stop R2500 | stop R2500 |
| short_zip | `0` | `0` | `0` | stop R2500 | stop R2500 |
| empty_take | stop refused_definition | `-9223372036854775808` | `-9223372036854775808` | stop R4119 | stop R4119 |
| skip_zip | `2` | `2` | `2` | stop R4119 | stop R4119 |
| global_chain | stop refused_translation | `true\n0` | `true\n0` | `false\n3` | `false\n3` |
| global_saved | stop refused_translation | `false\n0` | `false\n0` | `false\n3` | `false\n3` |
| core_chain | `false\n3` | `true\n0` | `true\n0` | `false\n3` | `false\n3` |
| core_saved | `false\n3` | `false\n0` | `false\n0` | `false\n3` | `false\n3` |
| count_zip | `0\n2` | `0\n2` | `0\n2` | stop R2500 | stop R2500 |

19 matching completions in replay and rc2.
