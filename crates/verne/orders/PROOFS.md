# orders: proof ledger

What `orders` claims, and how each claim stands (#369; the format is `tools/typescript/src/proof_ledger.ts`'s).

| Id | Claim | Status | Rests on |
|---|---|---|---|
| `orders.search` | if `search` finishes, each end that any order of turns reaches is the end of an order that it gives, and each order that it gives ends (`EveryEnd`), for every `Place`; it builds no tree, and `told-all` takes its list of orders to one of `AllOrders.antt`'s (#4600) | proved: `search` | |
| `orders.tasks` | tasks on Verne's machine are such a `Place`: the system is `TaskOrders.antt`'s `many`, with every gate open, and its laws hold | proved: `tasks-laws` | |
| `orders.turn` | `turn` is one turn of the machine (`one`): what it leaves of the task, the process and the next cell's number | proved: `turn` | |
| `orders.free` | a turn that `free_turn` accepts touches only the task's own frame, or only looks up definitions, or is the task's last | proved: `free_turn` | |
| `orders.fields` | a turn that `field_turn` accepts reads or writes the one field that it names, so two of them on two objects, or two reads, change places | proved: `field_turn` | |
| `orders.marks` | every function ends and never panics; the search ends since each turn uses up one of those it was given | proved: `marks` | |
