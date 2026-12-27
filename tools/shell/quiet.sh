#!/usr/bin/env bash
# Runs a long command (bazel build/test, a .dev target, difftest, presubmit) and prints only its
# failures, open goals, `did NOT complete`, and one summary line with the full log's path (#2818).
# The work is tools/typescript/src/quiet.ts; its header says what is kept.
#
#   tools/shell/quiet.sh [--keep N] [--] CMD [ARGS...]
exec bun "$(cd "$(dirname "$0")/../.." && pwd)/tools/typescript/src/quiet.ts" "$@"
