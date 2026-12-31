# docs/rules/parsing.md (#3071): The line that closes a triple-quoted string counts towards its indentation.
# Printed by tools/typescript/src/rules.ts; change its table.
s = """
    a
    b
  """
println(s == "  a\n  b\n")
