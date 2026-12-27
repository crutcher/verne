# One program, many readings

In [the definition](../definition/ARCHITECTURE.md) each thing that Julia writes in C is a small program over nine verbs: read a cell, write one, make an object, ask for its address, … Such a program is a finite interaction tree, so each new way of reading it is written once, and what's proved of it holds for every primitive.

| Reading | What it says | State |
|---|---|---|
| `perform` | what the primitive does | the definition itself |
| `touches` | which cells and objects it touches, so which moves of two tasks can change places | proved there, `Commute.antt` |
| `careful` | an engine that has thrown objects away answers right, if it answers | proved there, `Collect.antt` |
| **`metered`** | **a limit inside a move: a host is asked before each verb and may refuse** | proved here, [Metered.antt](Metered.antt) |
| on types | what a primitive may give for arguments of these types | not tried |
| as code | the primitive printed as Rattle, for a compiled loop or a GPU | not tried; the verbs' continuations are functions, so the program would have to be data first |

`metered` answers a question that two designs had left open: how can a limit bound a move that does any amount of work? If the host lets a primitive through, it does what the definition says (`answers_right`). If not, nothing has happened, since a move is done whole. And a host with more room lets it through too, with the same answer and the same state (`larger_room`). What a primitive computes between two verbs, such as a big product or a question about types, isn't counted. Nor are the frame of a call, a tuple or an immutable struct, since no verb makes them: so this alone doesn't bound a program's memory.

To check it, put `Metered.antt` into `src/` of the definition's folder, name it in `src/Lib.antt`, and run `./check.sh`.
