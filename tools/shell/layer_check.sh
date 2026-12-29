#!/usr/bin/env bash
# One command for a layer's standard checks (#3448): bazel build and test of the crates touched (with the
# conformance tests, the drivers, the cli and the verne binary that binary_check and julia_tests run),
# presubmit --static, difftest, binary_check and julia_tests check, printed as one compact table; whole
# logs under build/layer_check/. The work is
# tools/typescript/src/layer_check.ts; its header lists the steps and the options.
# It checks the checkout the caller stands in, named in its first line, whichever checkout's copy of
# this script runs (caller_root.sh, #3527).
#
#   tools/shell/layer_check.sh --crates eval,lower [--skip S,...] [--only S,...] [--fuzz N] [--plan]
set -euo pipefail
. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/layer_check.sh)
echo "layer_check.sh: checking $root"
cd "$root"
exec bun tools/typescript/src/layer_check.ts "$@"
