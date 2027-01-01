# All methods of one function

`methods(f)`, the message of a `MethodError` and `supertype` of something that isn't a type ask Julia for every method of one function, old ones
included. An image has them if the exporter wrote the complete list ([method inventories](../../README.md#method-inventories)).

```sh
bun evaluator/count.ts programs definition/tools/programs/method-list --cores 1
```

M01 and M02 end with a `MethodError`, whose hints look through the list. M03 prints what Julia's table says about each method of three functions: its
number of arguments, whether it covers the question, its signature, and the mark on each of its variables. M05 prints the methods of `supertype`.
M04 adds a method to `length` and then asks for all: the order of old and new ones isn't in the image, so the definition stops.

[listing.jl](../../listing.jl) asks the same about every function that Julia 1.14.0-rc2 has, 9,051 of them: 3,303 marks are right, none is wrong, and the
definition stops for 218.
