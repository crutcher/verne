# A name `public` declared can't be declared `export`ed (#2354), in a nested module: the error names the
# module by its own name, `N`, not `Main.M.N`; the names before it in the statement are declared.
module M
module N
public a
export b, a
end
end
