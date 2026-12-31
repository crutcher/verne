# A struct written again with another field type is another type: an older value keeps the old one, and so do
# the methods that named it (`src/datatype.c:3153`).
struct Record
    value::Int
end
label(::Record) = "old record"
label(x) = "other"
saved = Record(3)

struct Record
    value::Bool
end
println(label(saved))
println(label(Record(true)))
