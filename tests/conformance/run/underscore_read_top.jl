# Reading `_` at the top level is rc1's syntax error too (#2266), even where a statement before assigned it.
_ = 5
println(1)
println(_)
