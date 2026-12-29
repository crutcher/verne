# Base's `IOError` uncaught for a path not found with a `~` in its message (#2416): rc2's `showerror` adds
# its hint that shells expand `~`.
throw(Base.IOError("open(\"~/missing.txt\", 0, 0): no such file or directory (ENOENT)", -2))
