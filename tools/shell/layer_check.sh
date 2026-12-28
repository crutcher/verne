#!/usr/bin/env bash
# One command for a layer's standard checks (#3448): bazel build and test of the crates touched (with the
# conformance tests, the drivers and the cli), presubmit --static, difftest, binary_check and julia_tests
# check, printed as one compact table; whole logs under build/layer_check/. The work is
# tools/typescript/src/layer_check.ts; its header lists the steps and the options.
#
#   tools/shell/layer_check.sh --crates eval,lower [--skip S,...] [--only S,...] [--fuzz N] [--plan]
set -euo pipefail
cd "$(dirname "$0")/../.."
exec bun tools/typescript/src/layer_check.ts "$@"
