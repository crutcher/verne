# An integer parameter alone selects between two methods.
# Also needs parametric struct lowering (#1702) and constructors.
# Lifted by: #1236
struct Tag{N} end
choose(x::Tag{1}) = "first"
choose(x::Tag{2}) = "second"
println(choose(Tag{2}()), " ", choose(Tag{1}()))
