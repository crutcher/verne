# Lowers one outside program with rc1, statement by statement, as rc1 itself does: each statement is lowered when those before it have run.
#
#     julia lower.jl PROGRAM.jl OUT.jls            a script: its statements
#     julia lower.jl --docs INPUTS.txt OUT.jls     an example of the documentation: inputs, with a line of `\x01` after each
#
# OUT.jls has `(:captured, inputs, bytes, n, order)`: the inputs, each `(silent, steps)`, and n objects, one after another in the bytes. An optional
# `(:setup, prefix)` precedes it. A step is `(kind, i)`, where object i is a CodeInfo for `:thunk`, a literal for `:value`, and a text that the
# lowering wrote for `:stdout` and `:stderr`; or it is `(:cant, why)`.
# The last field records Main's slot order. An extra `true` follows if exit hooks changed during the run.
# A script is one input. After a statement that throws, a script is over, and an example goes on with its next input.
#
# Nothing here may leave a name in `Main`, where the program runs. The functions are called in the world of now, so a program that changes one of
# `Base` doesn't change them. What belongs to the program, they call in the newest.
let own = Base.Module(:Lowering)
    Base.include(own, "lowering.jl")
    main = Base.invokelatest(Base.getglobal, own, :main)
    Base.invoke_in_world(Base.get_world_counter(), main, Base.ARGS)
end
