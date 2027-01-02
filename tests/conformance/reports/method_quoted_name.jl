# A callee whose name isn't an identifier, in a `MethodError` (#4640).
var"k l"(x) = x
var"k l"(1, 2)
