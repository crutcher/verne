#!/usr/bin/env python3
"""The old difftest command, passed on to `tools/typescript/src/difftest.ts` with its arguments:

    tools/python/difftest.py nat --fuzz 20000 --seed 7

The engine moved to TypeScript in #1948 and the generators followed a crate at a time (#1971); the
last, lower's, and with them this file's Python side, went in #1995. Only the pass-through is left.
"""

import os
import sys

from toolkit import ROOT

if __name__ == "__main__":
    os.execvp("bun", ["bun", str(ROOT / "tools/typescript/src/difftest.ts"), *sys.argv[1:]])
