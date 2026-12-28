# expect: matchers for tests

`expect` checks values in Rattle tests the way googletest-rust does: `verify_that_pure!(tokens.len(), eq(3))?` in a runner's body, `expect_that_pure!(log, tokens.len(), eq(3))` to go on after a failure. A failure says where the check is, what it wanted, what it found and why that doesn't match. Each matcher is a generic struct whose `matches` is proved to return its spec, so a proved test can use a match as a fact. It sits on [`show`](../show) (the `Text` that messages are built in, and `Show`) and [`testkit`](../testkit/src/lib.rt) (the linear `Recorder`), and its design is in [docs/design/testing.md](../../../docs/design/testing.md#the-matchers-expect).

**Use it when** a test compares values and a failure should say what differed: unit tests, `check` properties (through `verify_that_why!`), and proved tests that want to learn a fact from a check.

**Not for**:
- Checks in shipped code. A test's failure prints and aborts; library code returns errors as values.
- Generating values or shrinking them. That is [`check`](../check/src/lib.rt).
- Comparing with a reference implementation. That is a differential test, outside Rattle.

## A test

A new test runs its body on `testkit`'s runner, where it can't print or panic, and checks with
`verify_that_pure!` (ends the body, googletest-rust's `verify_that!`) and `expect_that_pure!` (goes on):

```rattle
use expect::{eq, gt, Env, Failure, Log, Rng};

#[test]
#[partial]
fn lexes() -> u8
    always io { ⊤ }
{
    Env::new().check(|log: &mut Log, _: &mut Rng| -> Result<(), Failure>
        total_if { ⊤ }
    {
        let tokens = tokenize(b"a + 1");
        verify_that_pure!(tokens.len(), eq(5))?;
        expect_that_pure!(log, tokens[0].length, gt(0));
        Ok(())
    }).finish()
}
```

- After `verify_that_pure!(tokens.len(), eq(5))?`, the proof knows `length tokens ≡ 5`, so `tokens[0]` is in
  bounds.
- `finish()` is the one host: it prints the log's failures and gives the test's status.

An older test keeps a `Recorder`, which prints each failure at once, and may `assert_that_panics!`:

```rattle
#[test]
#[partial]
fn lexes() -> u8
    requires io { [] ≡ io.old }
    panics_only_if { ⊤ }
    always io { ⊤ }
{
    let mut recorder = Recorder::new();
    let tokens = tokenize(b"a + 1");
    expect_that_io!(&mut recorder, tokens.len(), eq(5));
    assert_that_panics!(tokens[0].length, gt(0));
    recorder.finish()
}
```

- The io clauses let it print, and `panics_only_if` lets `assert_that_panics!` abort in a `#![never_panics]`
  crate. The recorder is linear, so a test can't drop it and lose its failures.

A failure prints:

```
src/lexer.rt:120: expect_that_io!(tokens.len(), eq(5))
  Expected: is equal to 5
    Actual: 4,
      which isn't equal to 5
```

## The checks

The verbs are googletest-rust's ([ADR 0005](../../../adr/0005-test-environments/README.md)). Each name's suffix says its environment, and each is typed to it, so a check used in the wrong environment fails the build: `_pure` (total, never panics, no I/O: a runner's body), `_why` (pure, into a `Text`: `check`'s properties), `_io` (prints, through a `Recorder`), `_panics` (aborts). `prove_that!` and `prove_true!` take no qualifier: proved at build, they do nothing at run time, so one form fits every environment.

| Check | On a failure | Gives |
|---|---|---|
| `verify_that_pure!(actual, m)` | returns `Err(Failure)` with it; prints nothing | `Result<(), Failure>`: with `?`, the spec holds after it |
| `expect_that_pure!(log, actual, m)` | records it in `log`, a `&mut Log`, and prints nothing (the host's `finish` does) | whether it matched |
| `verify_true_pure!(c)`, `expect_true_pure!(log, c)` | as `verify_that_pure!(c, eq(true))` and `expect_that_pure!(log, c, eq(true))`: `verify_true_pure!(c)?` is the runner's `assert!(c)` | as those do |
| `prove_that!(actual, m)`, `prove_true!(c)` | can't fail: the build proves the match where the check is written, and refuses a claim it can't prove. No qualifier, since nothing happens at run time: it holds in every environment | nothing; after it, the spec holds |
| `verify_fails_pure!(r, m)`, `expect_fails_pure!(log, r, m)`, `expect_fails_io!(rec, r, m)`, `assert_fails_panics!(r, m)`, `prove_fails!(r, m)` | that a failure happens: each is its `_that` form on a `Result` with `err(m)`, so it passes only on an `Err` whose error matches. A crate whose failures aren't a `Result` gives matchers of its own, in its testing subcrate | as its `_that` form |
| `assert_that_panics!(actual, m)` | prints it, and aborts the test (needs `panics_only_if { ⊤ }`) | nothing; after it, the spec holds |
| `verify_that_why!(why, actual, m)` | writes it into `why`, a `&mut Text`, on a line of its own: the form for `check`'s properties | whether it matched |


Each returns or ensures `M-Matcher.spec m actual`, so `if expect_that_io!(..) { .. }` knows the match in its branch. `actual` is borrowed, not moved, and its type needs `Show`.

## Matchers

| Matcher | Matches | Spec |
|---|---|---|
| `eq(x)`, `ne(x)` | a value equal to `x`, or not | `PartialEq`'s `eq a x`, or its `not` |
| `lt(x)`, `le(x)`, `gt(x)`, `ge(x)` | a value less than `x`, and so on | `is_lt (partial_cmp a x)`, and so on |
| `anything()` | every value | `true` |
| `not(m)` | what `m` doesn't | `not` of `m`'s |
| `all_of![a, b, ..]` | what each of them matches | `all_hold [a, b, ..]`: `a x && b x && ..` |
| `any_of![a, b, ..]` | what one of them matches | `any_holds [a, b, ..]`: `a x \|\| b x \|\| ..` |
| `is_empty()` | a container with no elements | `is_nil items` |
| `has_len(m)` | a container whose length `m` matches | `m (length items)` |
| `contains(m)` | a container with an element that `m` matches | `any_item m items` |
| `each(m)` | a container whose every element `m` matches (an empty one too) | `all_items m items` |
| `elements_are![a, b, ..]` | a container of as many elements, matched in order | `pairwise [a, b, ..] items` |
| `unordered_elements_are![a, b, ..]` | a container of as many elements, matched in some order, one each | `pairs_up [a, b, ..] items` |
| `starts_with(p)` | a list that begins with the slice `p` | core's `starts_with eq items p` |
| `ends_with(p)` | a list that ends with `p` | core's `ends_with eq items p` |
| `contains_substring(p)` | a list with `p` as a run of its elements | `has_infix eq items p` |
| `some(m)`, `none()` | `Some(x)` where `m` matches `x`; `None` | `some_is m a`, `is_none a` |
| `ok(m)`, `err(m)` | `Ok(x)` or `Err(e)` that `m` matches | `ok_is m a`, `err_is m a` |
| `(ma, mb)`, `(ma, mb, mc)` | a pair or triple, part by part | `ma a.0 && mb a.1 ..` |
| `field(part, m)` | a value whose part, as the `Part` impl `part` reads it, `m` matches | `m (get part a)` |

A container is any `Seq`: a `Vec<T>`, a `&[T]`, a `String` or a `&str`, whose `items` are its elements (a string's are its bytes). The text matchers take any list whose elements have `PartialEq`, so `contains_substring(&[8, 9])` matches `vec![7, 8, 9]`. The pattern is written as bytes: `starts_with(b"fn")`, or `"ción".as_bytes()`.

## In a property of `check`

A property says what it drew with `note!`, and states its checks with `verify_that_why!` into its `why`. A failure then reads as a test's does, after the values:

```rattle
impl Property for AddsBack {
    fn holds(&self, c: &mut Choices, why: &mut Text) -> bool {
        let a = word(c, 0, 1000);
        let b = word(c, 0, 1000);
        note!(why, a, b);
        verify_that_why!(why, (a + b) - b, eq(a)) && verify_that_why!(why, a + b, ge(a))
    }
}
```

```
a = 0, b = 0
crates/rattle/expect/src/tests.rt:341: verify_that_why!((a + b) - b, eq(a))
  Expected: is equal to 0
    Actual: 1,
      which isn't equal to 0
```

## How a value shows

`shown(&x)` is the bytes `x` shows as, for a test of a `Show`: `expect_that_io!(r, shown(&v), eq(b"Int64(0x1)".to_vec()))`, whose failure prints both sides as byte strings. `quoted(bytes)` is text that shows as a quoted string (quotes and control bytes escaped, bytes past ASCII as they are, so UTF-8 reads as itself) and is equal by its bytes, for a generated program in a property's `note!`.

## Parts of a value

A tuple of matchers matches a tuple: `some((elements_are![eq(1000)], anything()))` matches what `check`'s `falsify` returns for a shrunk case of one choice, 1000. A struct's field needs a `Part`, a few lines that say which field it is:

```rattle
#[derive(Clone, Copy)]
struct TokenKind;

impl Part<Token> for TokenKind {
    type Of = Kind;

    ghost get = { λ _ t. t.kind };

    fn get<'a>(&self, whole: &'a Token) -> &'a Kind {
        &whole.kind
    }

    fn name(&self) -> &'static str {
        "kind"
    }
}

expect_that_io!(&mut recorder, tokens, each(field(TokenKind, ne(Kind::Error))));
```

`get` is proved to return the ghost `get`, so a proof sees through `field` as through any matcher. A failure reads "whose field kind is Error, which is equal to Error".

## Modules

| Module | What it has |
|---|---|
| `compare` | The comparisons: `eq`, `ne`, `lt`, `le`, `gt`, `ge`, `anything`. |
| `matcher` | The `Matcher` trait. |
| `combine` | The combinators: `not`, `all_of!`, `any_of!`. |
| `contain` | The container matchers: `is_empty`, `has_len`, `contains`, `each`, `elements_are!`, `unordered_elements_are!`. |
| `text` | The text matchers: `starts_with`, `ends_with`, `contains_substring`. |
| `option` | `some`, `none`, `ok`, `err`. |
| `parts` | Tuples of matchers, and `field` with its `Part` trait. |
| `showing` | `shown` and `quoted`. |
| `list` | Internal: the list of matchers that `all_of!` and the container matchers hold. |
| `seq` | Internal mechanics, but public: `Seq`, the elements of a container as a slice. |
| `testing` | For testing a matcher's text: `describes`, `explains`, `failure_at` (#178). |
| (re-exported) | `Show` and `push_quoted` come from the [`show`](../show) crate, so a type's own crate can implement `Show` (Rattle enforces the orphan rule). `Text` comes from there too, through `testkit`. |
| `run` | Internal: what the checks and `note!` call, and the one function that writes a failure. |

## Writing a matcher

A matcher is a struct, an impl of `Matcher<T>`, and a function that makes it:

```rattle
/// `even()`: matches an even number.
#[derive(Clone, Copy)]
pub struct Even;

impl Matcher<u64> for Even {
    ghost spec = { λ _ a. eqb (a % 2) 0 };

    fn matches(&self, actual: &u64) -> bool {
        *actual % 2 == 0
    }

    fn describe(&self, positive: bool, out: &mut Text) {
        out.push(if positive { b"is even" } else { b"is odd" });
    }
}
```

- `spec` is what `matches` is proved to return. Write it with spec functions that a reader trusts, such as a trait's ghost members (`T-PartialEq.eq`).
- `describe(positive, out)` says what a match is, or with `positive` false what a mismatch is. `not` flips it.
- `explain` is optional. By default it is "which" and the description that holds of the value.
- Make the struct `Drop` or `Copy`: the macros drop the matcher after the check.

## How it is tested

- **Proofs.** The crate is `#![total]`: matching, describing and showing end and never panic. Each matcher's `matches` is proved to return its spec. Proved helpers in `src/tests.rt` show that a proof sees through each matcher: after `eq(3).matches(&x)` gives true, `x ≡ 3`.
- **Tests,** written with `expect` itself: each matcher's results, and the exact text of its failures, against texts built with `line!()`. The test `compares` is total, so the build proves its claims.
- **Planted bugs.** For each matcher, a bug in `matches` fails the build, and a bug in its text fails a test. The pull requests list them.
- **Mutants.** `bun tools/typescript/src/mutants.ts expect --all` (#1484): 274 of 275 killed. The 40 survivors of the first run were the explanations of a value that matches (`any_of`, `contains`, `each`, `elements_are`, `unordered_elements_are`, pairs and triples), triples' and `err`'s descriptions, and the runners' edges (a one-byte `why`, a one-character matcher, a failed `expect_that_pure!`'s and `expect_that_io!`'s count). Tests kill each now. The one survivor listed in `tests/mutants/expect.txt` is `assert_panics` not reporting before it aborts: the text it reports is tested (`panic_text`), but no contract can say that a write comes before a panic.

## Pitfalls

- **The first argument of `expect_that_pure!`, `expect_that_io!` and `verify_that_why!` is a `&mut`.** Write `expect_that_io!(&mut recorder, ..)` for a recorder of the test's own, `expect_that_pure!(log, ..)` in a runner's body, and `verify_that_why!(why, ..)` where `why` is already a `&mut Text`.
- **A value captured by a runner's body loses what the proof knew of it:** in `let x = 5; check(|..| { verify_that_pure!(x + 1, ..) })` the sum may overflow. Make such values inside the body.
- **A test that prints needs `requires io { [] ≡ io.old }` and `always io { ⊤ }`,** and in a `#![total]` crate, `#[partial]`. A helper that prints needs only `always io { ⊤ }`, so that it can be called after other IO.
- **`assert!` in a test of a confined crate prints nothing** when it fails. Prefer `expect_that_io!` (or, on the runner, `verify_that_pure!`), which shows both sides.
- **A matcher's text has no contract.** Test it, as `src/tests.rt` does, with `testing`'s helpers: `describes(m, positive)` and `explains(m, actual)` give its text, and `failure_at(file, line)` the start of a failure's, for a line taken by `let line = line!();` on the check's line (#178).
- **A failure's text has the check's line.** A test of that text takes the line with `let line = line!();` on the same line as the check.
- **`eq(x)` needs `PartialEq` and `Show` on the value's type.** Implement both in the type's own crate, as `Nat` and `BigInt` do; `Show` is in the `show` crate so that any crate can. For a type with only an equality method of its own, write a small matcher.
- **`check`'s generators aren't total,** so in a `#![total]` crate a property's `holds` is `#[partial]`.
- **`all_of!` and `any_of!` stop at the first part that decides,** as `&&` and `||` do. A part after it isn't run.
- **`unordered_elements_are!` searches with backtracking.** Its worst case grows fast with the lists' lengths, so keep its lists short, or sort the values and use `elements_are!`.
- **A text matcher's pattern prints as bytes** (`b"fn"`), even when the value is a `&str`.
- **There is no `field!` macro.** Rattle takes only numbers, `true`, `false` and paths for a macro's variables in ghost text, so a macro can't write `t.kind` into `ghost get`. Write the `Part` impl, as above.
- **A `Part`'s field has to be visible to its ghost text,** so a field of another crate's struct must be `pub`.
- **Import the macros by name in another crate:** `use expect::{expect_that_pure, verify_that_pure, elements_are};`. A macro of another crate isn't in scope otherwise.
