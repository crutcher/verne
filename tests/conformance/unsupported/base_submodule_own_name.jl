# A name of one of Base's submodules that isn't Base's own binding (#2845): Verne binds only the names a
# submodule shares with Base (`Base.Iterators.first === first`), so `Base.Iterators.take` is refused.
# Lifted by: #3152
println(1)
println(Base.Iterators.take)
