# A method that is added later is seen by an older caller from the next top-level call on (manual,
# "The World Age mechanism").
struct Reserved end
struct Available end

label(x) = "ordinary"
labels() = (label(Reserved()), label(Available()))

println(labels())
label(::Reserved) = "reserved"
println(labels())
