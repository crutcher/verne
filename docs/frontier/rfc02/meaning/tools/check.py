#!/usr/bin/env python3
"""Check one crate's specs, lemmas and proofs as they lie in the working tree, in seconds, without a Bazel build.

  check.py CRATE contracts                    specs and lemmas
  check.py CRATE theorem --only FUNCTION      proofs too; only this function's goals, and every proof file is still read

CRATE is a crate of crates/verne, such as eval, lower or cli. Once before, and again when a crate below has changed on disk:

  bazel build //crates/verne/eval:eval.dev //crates/verne/lower:lower.dev //crates/verne/cli:cli.dev

It checks the checkout in which it is started. It runs Rattle with the very inputs that Bazel would give it, read from those `.dev` files. What it made for one crate is used for the crates above, so
check them in order: after `eval contracts`, `lower contracts` before `cli`. FUNCTION has to be the name of a function of the crate; a lemma's name gives
an error at once. It is a trial and no verdict: that is `bazel build //crates/verne/CRATE`.

Each checkout has one folder for what the checks make, and a check waits for the one that runs there. Two at once need two checkouts, or SIDE=b for a second folder.
A folder in which nothing has changed for 12 hours loses its compiled files (*.contracts over 1 MB, *.oantt) when the next check starts; logs stay. A copy that
should stay whole gets the folder's name with -keep behind it. So after a night the crates above take Bazel's contracts again until the crate below is checked here.
Each check says which ones it took.

Environment: NAME (goes into the log's name, to keep the logs of several attempts), SIDE, THREADS (default 6), LINES (default 60),
VERNE_CHECKS (where the folders are; default /var/tmp/verne-checks-USER).
"""
import fcntl, getpass, glob, hashlib, os, re, shlex, stat, subprocess, sys, time

if len(sys.argv) < 3 or sys.argv[2] not in ('contracts', 'theorem'):
    sys.exit(__doc__)
crate, step, options = sys.argv[1], sys.argv[2], sys.argv[3:]
if os.environ.get('OUT'):
    sys.exit('OUT is gone: a checkout has one folder. NAME=try2 keeps a log of its own, SIDE=b gives a second folder.')
name, side = os.environ.get('NAME', ''), os.environ.get('SIDE', '')
if not re.fullmatch(r'[\w-]*', name + side):
    sys.exit('NAME and SIDE: letters, digits, - and _')
root = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True).stdout.strip()
if not os.path.isdir(f'{root}/crates/verne/{crate}'):
    sys.exit(f'Start it in a checkout that has crates/verne/{crate}.')
own = os.path.join(os.environ.get('VERNE_CHECKS') or f'/var/tmp/verne-checks-{getpass.getuser()}', hashlib.sha256(root.encode()).hexdigest()[:12])
out = own + (f'-{side}' if side else '')
os.makedirs(out, exist_ok=True)


def locked(folder, wait):
    """The folder's lock, which ends with this process; None if another check has it and we don't wait."""
    f = open(f'{folder}/lock', 'a')
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        if not wait:
            return None
        print(f'[waiting for the other check in {folder}; SIDE=b gives a second folder]', flush=True)
        fcntl.flock(f, fcntl.LOCK_EX)
    return f


def clean(folder):
    """Removes the compiled files from a folder of this checkout in which nothing has changed for 12 hours."""
    # os.walk goes into no link, and lstat asks the link itself: what lies behind one is somebody else's
    files = {p: os.lstat(p) for top, _, names in os.walk(folder) for p in (f'{top}/{n}' for n in names if n != 'lock')}
    if not files or time.time() - max(s.st_mtime for s in files.values()) < 12 * 3600:
        return
    old = [p for p, s in files.items() if stat.S_ISREG(s.st_mode) and (p.endswith('.oantt') or p.endswith('.contracts') and s.st_size > 2**20)]
    size = sum(files[p].st_size for p in old)
    for p in old:
        os.remove(p)
    if old:
        print(f'[removed {len(old)} compiled files of more than 12 hours ago, {size / 2**30:.1f} GiB, from {folder}]')


held = locked(out, True)
for folder in [own, *glob.glob(f'{own}-*')]:
    if folder.startswith(f'{own}-keep') or os.path.islink(folder):
        continue
    other = folder == out or os.path.isdir(folder) and locked(folder, False)
    if other:
        clean(folder)

dev = f'{root}/bazel-bin/crates/verne/{crate}/{crate}.dev'
if not os.path.exists(dev):
    sys.exit(f'{dev} is missing. First: bazel build //crates/verne/{crate}:{crate}.dev')
files = os.path.realpath(dev + '.runfiles')
command = next(line for line in open(dev).read().split('\n') if ' theorem ' in line)

# The options with a value that Bazel gives, in their order.
VALUED = ('--logic', '--contracts', '--interface', '--records', '--logic-hashes', '--checked-logic')
words, given, i = shlex.split(command), [], 0
while i < len(words):
    if words[i] in VALUED:
        given.append((words[i], words[i + 1]))
        i += 1
    i += 1


taken = []


def place(p):
    """Where an input lies: ours, if an earlier check made it, or Bazel's."""
    if p.startswith('crates/'):
        ours = f'{out}/{os.path.basename(p)}'
        found = ours if os.path.exists(ours) and p.endswith(('.contracts', '.records')) else f'{files}/_main/{p}'
        if not os.path.exists(found):
            found = f'{root}/bazel-bin/{p}'
        if p.endswith('.contracts') and os.path.exists(found):
            taken.append((found == ours, os.path.getmtime(found), os.path.basename(p)[:-10]))
        return found
    if '=' in p:
        name, path = p.split('=', 1)
        return name + '=' + os.path.normpath(f'{files}/_main/{path}')
    return os.path.normpath(f'{files}/_main/{p}')


theorem = step == 'theorem'
run = ['nice', '-n', '19', f'{files}/rattle+/rattle', step, '--threads', os.environ.get('THREADS', '6'), *options, '--untracked', '--crate-name', crate]
run += ['--trial', '--output', f'{out}/{crate}.theorem'] if theorem else ['--output', f'{out}/{crate}.contracts']
for option, value in given:
    if theorem or option != '--records':
        run += [option, place(value)]


def texts(folder, option, prefix=''):
    base = f'{root}/crates/verne/{crate}/{folder}'
    for f in sorted(glob.glob(f'{base}/**/*.antt', recursive=True)):
        run.extend([option, f'{prefix}{os.path.relpath(f, base)}={f}'])


spec = '--spec' if theorem else '--antt'
texts('lemmas', spec, 'Lemmas/')
texts('specs', spec)
if theorem:
    texts('proofs', '--antt')
run.append(f'{root}/crates/verne/{crate}/src/lib.rt')

if taken:
    def when(t):
        return time.strftime('%d %b %H:%M', time.localtime(t))
    mine, bazels = [f'{c} of {when(t)}' for o, t, c in sorted(taken) if o], sorted((t, c) for o, t, c in taken if not o)
    print(f"[contracts of the crates below: checked here: {', '.join(mine) or 'none'}; Bazel's: "
          + (f"{', '.join(c for _, c in bazels)}, of {when(bazels[0][0])} to {when(bazels[-1][0])}" if bazels else 'none') + ']', flush=True)
start = time.time()
done = subprocess.run(run, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, cwd=root)
text = re.sub(r'\x1b\[[0-9;]*m', '', done.stdout)
log = f"{out}/{crate}.{step}.{name + '.' if name else ''}log"
with open(log, 'w') as f:
    f.write(text)
lines = [line for line in text.split('\n') if 'brought in here' not in line and 'nothing in this file uses' not in line]
print('\n'.join(lines[:int(os.environ.get('LINES', '60'))]))
print(f'[{crate} {step}: exit {done.returncode}, {time.time() - start:.1f} s; all of it in {log}]')
sys.exit(done.returncode)
