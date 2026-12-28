# Three archived programs replace Compiler.return_type with a table.
# Specify the small adapter locally so its body and slot check uses no
# exporter or toy code. The reader recomputes every answer in Julia.
module Export
module Toy
module Recorded
mutable struct Answer
    asked::Any
    type::Any
    next::Any
end
mutable struct Answers
    first::Any
end
const ANSWERS=Answers(nothing)
function find(asked)
    a=ANSWERS.first
    while a!==nothing
        a.asked===asked && return a
        a=a.next
    end
    nothing
end
function return_type(asked...)
    a=find(asked)
    a===nothing ? Any : a.type
end
end
end
end
