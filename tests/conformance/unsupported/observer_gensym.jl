# `gensym` counts its calls (#4037): dropping one renames the next.
# Julia prints false.
# Lifted by: #1448
println(gensym() === gensym())
