#!/usr/bin/env bash
# What this machine has for working on Verne, and what an agent on it may then claim (#1463;
# docs/TOOLCHAIN.md, "Portable profile").
#
#   tools/shell/doctor.sh            plain lines: each tool, then what may be claimed
#   tools/shell/doctor.sh --json     the same as one JSON object, for agents
#
# Required: Bazel through Bazelisk (so that `tools/bazel`, the slot gate, runs), the Rattle checkout
# that MODULE.bazel's `local_path_override` names (or the last `--override_module=rattle=PATH` in
# user.bazelrc or ~/.bazelrc), at the pin and with its compiler built; a definition of every
# `--config` the bazelrc files ask for (a worktree's user.bazelrc); `flock` (the gate's); `bun`;
# and Python 3.12 or later. Optional, and some gate what may be claimed: the reference Julia
# (tools/reference_julia), found as julia_probe.sh finds it, starting from `$JULIA` (the Python tools'
# override) or `julia`; `systemd-run --user` with the memory controller (probe.sh's caps); `gh`
# (claims and hand-offs); kache (speed only); the Bazel slot directory; the row files' merge driver.
#
# It exits 0 when every required tool is present, and 1 otherwise. It only reads: it installs,
# creates and changes nothing (not even the slot directory, which tools/bazel makes on first use).
# VERNE_DOCTOR_CGROUP_ROOT (default /sys/fs/cgroup) and VERNE_DOCTOR_CHECKOUT (whose bazelrc files and
# .git are read for the user.bazelrc item) are for its tests.
set -uo pipefail

. "$(dirname "$0")/caller_root.sh"
root=$(caller_root tools/shell/doctor.sh) || exit 2
json=no
case "${1:-}" in
    --json) json=yes ;;
    "") ;;
    *) sed -n '2,20p' "$0"; exit 2 ;;
esac

names=() kinds=() states=() details=() gates=()
# add NAME KIND STATE DETAIL [GATE]: KIND is required or optional; STATE is ok, missing or absent
# (absent: not there, and nothing is lost); GATE is what can't be claimed without it.
add() {
    names+=("$1") kinds+=("$2") states+=("$3") details+=("$4")
    if [[ "$3" == missing && -n "${5:-}" ]]; then gates+=("$5"); fi
}
have() { command -v "$1" > /dev/null 2>&1; }
tilde() { echo "${1/#$HOME/\~}"; }

# --- Required ---------------------------------------------------------------------------------------

if ! have bazel && ! have bazelisk; then
    add bazel required missing "neither bazel nor bazelisk is on the path: install Bazelisk, which reads .bazelversion and runs tools/bazel"
elif have bazel && [[ "$(basename "$(readlink -f "$(command -v bazel)")")" == bazelisk* ]]; then
    add bazel required ok "bazel is Bazelisk ($(command -v bazel)): it runs tools/bazel, then Bazel $(cat "$root/.bazelversion")"
elif have bazelisk; then
    add bazel required ok "bazelisk at $(command -v bazelisk) (run it as bazelisk, or link bazel to it): it runs tools/bazel, then Bazel $(cat "$root/.bazelversion")"
else
    add bazel required missing "$(command -v bazel) isn't Bazelisk, so tools/bazel's slot gate and .bazelversion are skipped: install Bazelisk"
fi
[[ -x "$root/tools/bazel" ]] || add tools/bazel required missing "tools/bazel isn't executable"

if have flock; then
    add flock required ok "$(command -v flock) (tools/bazel's slots)"
else
    add flock required missing "flock isn't on the path; tools/bazel's slots need it (util-linux)"
fi

# The Rattle checkout: Bazel reads ~/.bazelrc after the workspace's .bazelrc (which imports
# user.bazelrc), so the last override in that order wins; with none, MODULE.bazel's path.
rattle="" from=""
for rc in "$root/user.bazelrc" "$HOME/.bazelrc"; do
    [[ -r "$rc" ]] || continue
    line=$(grep -oE -- '--override_module[= ]rattle=[^ ]+' "$rc" | tail -1)
    if [[ -n "$line" ]]; then rattle="${line#*rattle=}" from="--override_module in $(tilde "$rc")"; fi
done
if [[ -z "$rattle" ]]; then
    rattle=$(awk '/local_path_override\(/ {on=1} on && /module_name *= *"rattle"/ {r=1} on && /path *=/ {p=$0} on && /\)/ {if (r) {print p; exit} on=0; r=0; p=""}' "$root/MODULE.bazel" |
        sed -E 's/.*path *= *"([^"]*)".*/\1/')
    from="MODULE.bazel's local_path_override"
fi
rattle="${rattle//%workspace%/$root}"
[[ "$rattle" == /* ]] || rattle="$root/$rattle"
rattle=$(cd "$rattle" 2> /dev/null && pwd -P || echo "$rattle")
pin=$(grep -oE '^\| Commit \| `[0-9a-f]{40}`' "$root/docs/TOOLCHAIN.md" | grep -oE '[0-9a-f]{40}')
if [[ ! -f "$rattle/MODULE.bazel" ]]; then
    add rattle required missing "no Rattle checkout at $rattle ($from): clone it at the pin (docs/TOOLCHAIN.md), or point user.bazelrc at one with common --override_module=rattle=/absolute/path/to/rattle/rattle"
elif [[ ! -x "$rattle/build/rattle" ]]; then
    add rattle required missing "$rattle ($from) has no compiler at build/rattle: bootstrap it (docs/TOOLCHAIN.md, \"Building Rattle\"; hours)"
else
    at=$(git -C "$rattle" rev-parse HEAD 2> /dev/null || true)
    if [[ -n "$pin" && "$at" == "$pin" ]]; then
        add rattle required ok "$(tilde "$rattle") ($from), compiler built, at the pin ${pin:0:12}"
    else
        add rattle required missing "$(tilde "$rattle") ($from) is at ${at:-no commit}, not the pin $pin (docs/TOOLCHAIN.md), which presubmit.sh refuses even --static: check out the pin and rebuild"
    fi
fi

# The bazelrc files: every `--config=NAME` they ask for must be defined (a `CMD:NAME` line) in one of
# them, or every build stops at "Config value 'NAME' is not defined". ~/.bazelrc may ask for a config
# that the checkout's git-ignored user.bazelrc defines, and git doesn't copy that file into a worktree
# (#2818): a linked worktree with none, beside a main checkout with one, is missing it.
# VERNE_DOCTOR_CHECKOUT (default: this checkout) is for its tests.
checkout=${VERNE_DOCTOR_CHECKOUT:-$root}
rcs=("$checkout/.bazelrc" "$checkout/user.bazelrc" "$HOME/.bazelrc")
asked=$(for rc in "${rcs[@]}"; do [[ -r "$rc" ]] && grep -v '^ *#' "$rc"; done | grep -oE -- '--config[= ][A-Za-z0-9_-]+' | sed -E 's/--config[= ]//' | awk '!seen[$0]++')
undefined=()
for name in $asked; do
    defined=no
    for rc in "${rcs[@]}"; do
        [[ -r "$rc" ]] && grep -qE "^ *[a-z]+:$name( |$)" "$rc" && defined=yes
    done
    [[ $defined == yes ]] || undefined+=("$name")
done
main=""
if [[ -f "$checkout/.git" ]]; then
    gitdir=$(sed -n 's/^gitdir: //p' "$checkout/.git")
    [[ "$gitdir" == */.git/worktrees/* ]] && main="${gitdir%/.git/worktrees/*}"
fi
if [[ -n "$main" && ! -f "$checkout/user.bazelrc" && -f "$main/user.bazelrc" ]]; then
    add user.bazelrc required missing "this worktree has no user.bazelrc, and the main checkout $(tilde "$main") has one${undefined:+ (it defines what ~/.bazelrc asks for: ${undefined[*]})}: run $(tilde "$main")/tools/shell/worktree.sh $(tilde "$checkout"), which copies it"
elif (( ${#undefined[@]} > 0 )); then
    add user.bazelrc required missing "the bazelrc files ask for --config=${undefined[*]}, which none of them defines, so every build fails with \"Config value '${undefined[0]}' is not defined\": define it in user.bazelrc, or drop it from ~/.bazelrc"
elif [[ -f "$checkout/user.bazelrc" ]]; then
    add user.bazelrc required ok "$(tilde "$checkout/user.bazelrc"); every --config the bazelrc files ask for is defined"
else
    add user.bazelrc required ok "none, and none is needed: every --config the bazelrc files ask for is defined"
fi

if have bun; then
    add bun required ok "bun $(bun --version 2> /dev/null) at $(command -v bun) (the TypeScript tools)"
else
    add bun required missing "bun isn't on the path; the TypeScript tools and presubmit's checks need it (https://bun.sh)"
fi

if have python3; then
    py=$(python3 -c 'import sys; print("%d.%d.%d" % sys.version_info[:3])' 2> /dev/null)
    if python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2> /dev/null; then
        add python3 required ok "Python $py (the remaining tools)"
    else
        add python3 required missing "Python ${py:-?} is older than tools/python/pyproject.toml's 3.12"
    fi
else
    add python3 required missing "python3 isn't on the path; the remaining tools need 3.12 or later"
fi

# --- Optional ---------------------------------------------------------------------------------------

# The reference Julia, as the one finder gives it (tools/shell/julia_probe.sh, #1772): what it runs
# is what presubmit.sh and the Python and TypeScript tools run.
want=$(cat "$root/tools/reference_julia")
no_julia="no items whose acceptance compares with Julia (difftests, conformance)"
read -r -a julia_flags < "$root/tools/reference_julia_flags"
if julia_words=$("$root/tools/shell/julia_probe.sh" --command 2> /dev/null); then
    mapfile -t julia_run <<< "$julia_words"
    julia_run=("${julia_run[@]:0:${#julia_run[@]}-${#julia_flags[@]}}")
    add julia optional ok "Julia $want as $(tilde "${julia_run[*]}"), which tools/shell/julia_probe.sh finds for presubmit.sh and the tools"
else
    tried=$("$root/tools/shell/julia_probe.sh" --command 2>&1 | tail -n +2 | sed 's/^ *//' | tr '\n' ';' | sed 's/;$//; s/;/; /g' || true)
    add julia optional missing "no Julia $want (tools/reference_julia): tools/shell/julia_probe.sh tried ${tried:-nothing}" "$no_julia"
fi

# probe.sh's cap is a transient scope's MemoryMax in the user's systemd manager, which needs the
# memory controller delegated to the user's cgroup.
no_probes="no limit probes (tools/shell/probe.sh's memory caps)"
cgroups="${VERNE_DOCTOR_CGROUP_ROOT:-/sys/fs/cgroup}"
if ! have systemd-run; then
    add systemd-run optional missing "systemd-run isn't on the path" "$no_probes"
elif ! state=$(systemctl --user is-system-running 2> /dev/null) && [[ "$state" != degraded ]]; then
    add systemd-run optional missing "no systemd user manager to run scopes in (systemctl --user: ${state:-unreachable})" "$no_probes"
else
    group=$(systemctl --user show -p ControlGroup --value 2> /dev/null || true)
    if [[ -r "$cgroups$group/cgroup.controllers" ]] && ! grep -qw memory "$cgroups$group/cgroup.controllers"; then
        add systemd-run optional missing "the user's cgroup ($group) has no memory controller, so MemoryMax caps nothing" "$no_probes"
    else
        add systemd-run optional ok "systemd-run --user scopes with the memory controller (probe.sh's caps)"
    fi
fi

if have gh; then
    add gh optional ok "gh at $(command -v gh) (schedule.py's claims, handoff.sh, pull requests)"
else
    add gh optional missing "gh isn't on the path" "no claims or hand-offs through schedule.py and handoff.sh: post the claim comment and open the PR on GitHub by hand"
fi

if have kache; then
    add kache optional ok "$(kache --version 2> /dev/null | head -1) (speed only: a rustc cache, for Rust builds such as Rattle's bootstrap)"
else
    add kache optional absent "not on the path (speed only: a rustc cache for Rust builds)"
fi

slots="${VERNE_BAZEL_SLOT_DIR:-$HOME/.cache/verne/bazel-slots}"
if [[ -n "${VERNE_BAZEL_SLOTS:-}" ]]; then
    add "bazel slots" optional ok "VERNE_BAZEL_SLOTS=$VERNE_BAZEL_SLOTS sets the count (tools/bazel)"
elif [[ -r "$slots/slots" ]]; then
    add "bazel slots" optional ok "$(tilde "$slots"): $(tr -dc 0-9 < "$slots/slots") at once (tools/shell/bazel_slots.sh sets it)"
elif [[ -d "$slots" ]]; then
    add "bazel slots" optional ok "$(tilde "$slots"), no count set: 2 at once"
else
    add "bazel slots" optional absent "$(tilde "$slots") isn't there yet: tools/bazel makes it on the first build and lets 2 run at once"
fi

# The row files' merge driver (#1742) is in the clone's git config, which a clone doesn't bring.
if [[ "$(git -C "$root" config --get merge.rows.driver 2> /dev/null)" == *rowmerge.ts* ]]; then
    add "row merge" optional ok "merge.rows.driver is set: ledgers, README tables and regression lists keep both sides' added rows"
else
    add "row merge" optional absent "merge.rows.driver isn't set (speed only: bun tools/typescript/src/rowmerge.ts --install), so two layers' added rows conflict as plain text"
fi
# The generated files' driver (#3390), set by the same --install.
if [[ "$(git -C "$root" config --get merge.generated.driver 2> /dev/null)" == *generated.ts* ]]; then
    add "generated merge" optional ok "merge.generated.driver is set: a generated file keeps one side, and generated.ts --fix reruns its generator"
else
    add "generated merge" optional absent "merge.generated.driver isn't set (speed only: bun tools/typescript/src/rowmerge.ts --install), so generated files conflict as plain text"
fi

# --- Report -----------------------------------------------------------------------------------------

ok=yes
for i in "${!names[@]}"; do
    if [[ "${kinds[$i]}" == required && "${states[$i]}" != ok ]]; then ok=no; fi
done
if [[ $ok == yes ]]; then
    may="claim:any items, and claim:maintainer ones for the maintainer's agents (claim:local stays with the coordinator's own pool)"
else
    may="nothing until the required tools are present"
fi

if [[ $json == yes ]]; then
    esc() {
        local s="$1"
        s="${s//\\/\\\\}" s="${s//\"/\\\"}" s="${s//$'\t'/\\t}" s="${s//$'\n'/\\n}"
        printf '"%s"' "$s"
    }
    printf '{"ok": %s, "tools": [' "$([[ $ok == yes ]] && echo true || echo false)"
    for i in "${!names[@]}"; do
        ((i > 0)) && printf ', '
        printf '{"name": %s, "kind": %s, "state": %s, "detail": %s}' \
            "$(esc "${names[$i]}")" "$(esc "${kinds[$i]}")" "$(esc "${states[$i]}")" "$(esc "${details[$i]}")"
    done
    printf '], "may_claim": %s, "except": [' "$(esc "$may")"
    if [[ $ok == yes ]]; then
        for i in "${!gates[@]}"; do
            ((i > 0)) && printf ', '
            esc "${gates[$i]}"
        done
    fi
    printf ']}\n'
else
    for kind in required optional; do
        echo "$kind:"
        for i in "${!names[@]}"; do
            [[ "${kinds[$i]}" == "$kind" ]] && printf '  %-8s %-12s %s\n' "${states[$i]}" "${names[$i]}" "${details[$i]}"
        done
    done
    echo "may claim: $may"
    if [[ $ok == yes ]]; then
        for g in "${gates[@]}"; do echo "  except: $g"; done
    fi
fi
[[ $ok == yes ]]
