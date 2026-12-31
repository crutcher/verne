# A literal parenthesis in a class needs no closing parenthesis (#3064).
println("before")
never_called() = r"[(]"
println("after")
