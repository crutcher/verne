# docs/rules/parsing.md (#3071): A line of only spaces doesn't change the indentation of a triple-quoted string.
# Printed by tools/typescript/src/rules.ts; change its table.
s = """
    x
 
    y"""
println(repr(s))
