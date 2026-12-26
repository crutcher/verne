# Core.eval resolves the same call in the chosen module.
# Also needs quoted calls under #1447.
# Lifted by: #2581
Int = Float64
code = :(Int(2.0))
println(Core.eval(Main, code), " ", Core.eval(Base, code))
