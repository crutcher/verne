# A name of Base's that Main hasn't read, assigned by `setglobal!` (#2525): 1.14 names Base as its owner,
# for a name of Core's too.
setglobal!(Main, :nothing, 1)
