# focus

Completed out of 10, in column order — 9, 10, 10, 6, 6.

| File | Text | Replay | rc2 | Verne recursion | Verne machine |
|---|---|---|---|---|---|
| **local_arg** | `101` | `10` | `10` | `10` | `10` |
| stored_arg | `101` | `101` | `101` | `101` | `101` |
| called_arg | `101` | `101` | `101` | stop R2500 | stop R2500 |
| **global_arg** | `101` | `10` | `10` | `10` | `10` |
| **local_callee** | `101` | throws MethodError | throws MethodError | stop R4703 | stop R4703 |
| direct_kw | stop form | `2` | `2` | stop unsupported | stop unsupported |
| reference | `101` | `101` | `101` | stop R1017 | stop R1017 |
| **missing_arg** | throws UndefVarError | `10` | `10` | `10` | `10` |
| keyword_reads | `05` | `05` | `05` | `05` | `05` |
| plain_call | `(1, 2)` | `(1, 2)` | `(1, 2)` | `(1, 2)` | `(1, 2)` |
