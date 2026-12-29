# Lifted by: #924
# A regex must expand before the definition is installed (#3064).
# Julia 1.14.0-rc2 prints before and after.
println("before")
never_called() = r"[(]"
println("after")
