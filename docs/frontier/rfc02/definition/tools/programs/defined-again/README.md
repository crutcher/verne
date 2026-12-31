# A type that is defined again

An object of an old definition prints with `@world(T, a:b)`. Julia's
`show` finds that out by reading the partitions of the name's
`Core.Binding`. The definition used to say that this field isn't set,
so the old object printed like a new one (#3184).

From RFC 02, with Julia 1.14.0-rc2 and the
[evaluator](../../../../evaluator/README.md):

```sh
bun evaluator/count.ts programs definition/tools/programs/defined-again --cores 3
```

W012 and W020 are right. The judge compares without the two numbers in
`@world(T, a:b)`, since Julia itself counts other worlds in another
process. It says so with each such verdict. W020 also counts a name's
partitions.

W021 stops after the first two lines, at a method that belongs to the
old type. That is safe. Printing an old object without `@world` is an
error.
