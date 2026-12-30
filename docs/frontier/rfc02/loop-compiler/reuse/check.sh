#!/bin/bash
set -eu
ulimit -S -s 524288
exec nice -n 19 bun "$(dirname "$0")/check.ts"
