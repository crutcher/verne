# The register of RFC 02 (with 01 and 12)

What we claim, found, ask and decided, one row each, so that it outlives the sessions that did the work.

| Page | Rows |
|---|---|
| [claims.md](claims.md) | **C**: what we say is true, how we know, where it stops, and who else checked it |
| [findings.md](findings.md) | **F**: bugs, gaps and traps, each with its issue |
| [questions.md](questions.md) | **B**: what blocks us. **Q**: open questions, and what would answer them. **A**: what we assume |
| [decisions.md](decisions.md) | **D**: decisions, with the options that lost |
| [julia.md](julia.md) | **L**: what Julia's bugs say about our design, and which to fix first |
| [ideas.md](ideas.md) | every idea that we have considered, and what became of it |
| [main.md](main.md) | **M**: where our design differs from `main` |

**The rules**

- The first cell is an id, a letter and a number, and no id is used twice. (The ideas have none.) The second is the status. A row that's over stays, with its status and its evidence.
- A finding becomes an issue as soon as it's confirmed, and the row links it. A design becomes one when others should build on it.
- A claim says *proved*, *ran* or *measured*, and where it stops. It counts as checked only if somebody other than its author reran it from the committed branch.
- Whoever ends a session adds its rows in the same commit as the work. Whoever plans the next one reads `--list open` first.

```bash
bun docs/frontier/rfc02/register/check.ts
```

finds broken rows: an id used twice, a status that doesn't exist, an empty cell among the first four. **That it passes says nothing about whether a claim is true,** or whether anybody checked it again: that's the last cell of the claim. In its summary *proved in part* counts as proved. The summary groups rows by the first status word, so *proved* includes *proved in part*. With `--issues` it also asks GitHub which linked issues have closed, and names the rows to look at again; `--list open` prints the id and third cell of each open row.
