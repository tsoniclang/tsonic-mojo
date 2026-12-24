# Work

What is open, in which order it is written, and how it is checked. The design does not depend on this page, which goes away when the work ends.

## 1. How to go on

1. Take the first open file of the lowest slice in [section 2](#2-open-files). Its first lines say what it owns, which section of the design and which file of `tsonic-js` it follows, the steps in their order, and the cases that prove it.
2. If the design needs a change, change it first.
3. Write the file. Every function has its signature already, and every caller is connected. A part that is not written stays a `link.refuse("name")`, in a runtime file `missing("name")`. So the branch always compiles, and a program that needs the part gets MOJO_UNSUPPORTED with the name.
4. When nothing is left, remove the instructions from the first lines, keep what the file owns, and remove its row here. `test/structure.test.mjs` compares the rows with the files.
5. Test after a large piece of work, not after each change.

| Command | What it does |
| --- | --- |
| `npm run build` | type-checks `src` and writes `dist` |
| `node test/support/cases.mjs` | compiles all shared cases without Mojo and counts what they wait for; with `--write` it writes `test/pending.txt` |
| `node test/support/cases.mjs lists/parts` | prints the output of the cases whose names begin so |
| `node --test test/cases.test.mjs` | runs every shared case that is emitted with Mojo and compares the results |
| `node --test test/runtime.test.mjs` | each file of the runtime, optimized and with the address checker. `--test-name-pattern=text` takes one of them. |
| `node --test test/command.test.mjs` | type-checks and builds `command` and `libraries` with `tsonic-js`, and builds a package with the result |
| `node scripts/unicode.mjs` | writes `src/runtime/unicode.mojo` |
| `npm test` | everything |

`TSONIC_MOJO` names the program `mojo` if it is not in the path. `node_modules/@tsonic` has links to the checkouts `host` (the shared compiler), `javascript` (`tsonic-js`) and `node-js`.

The files of `src` are written in the language that the released compiler knows: lists are `List<T>` with `appendRow` and `rowAt`, and imports of this repository end with `.js`. The files of `libraries` and `command` are written in the language of today: `T[]`, `for…of`, imports without an ending.

**The next step.** All shared cases with calls run and give their results, except one, which needs `new RegExp`. Programs with packages of Mojo and with native files run too. Next come slice 11 and the rules G1 to G7.

## 2. Open files

| File | Slice | Left to write | Waits for |
| --- | ---: | --- | --- |
| `src/emit/grant.ts` | 7 | the rules G1 to G7 | `emit/struct`, `emit/view` |
| `libraries/tool.mojo` | 11 | the platform for the finished command | slice 10 |

`src/emit/pattern.ts` refuses `new RegExp` until slice 11 has the platform in Mojo, with which `scripts/pattern-reader.mjs` can translate the reader of the shared compiler. `node test/support/cases.mjs` shows how many cases wait for each.

## 3. Slices

A slice ends when nothing of it waits. Slices 2 to 7 are written broadly, one after the other, then all shared cases and programs run once, the failures are collected, and they are corrected by their cause.

| | Contents | Done when |
| --- | --- | --- |
| 1 | Numbers, truth values, texts with `+` and templates, functions, branches, loops, failures, modules, constants of these, external functions. **Done.** | |
| 2 | The shared compiler of today, options of a user, refusals with a place. **Done.** | |
| 3 | Loans in local variables, results and fields. **Done**, except the rules G1 to G7. | the programs of [part 3](design/lld/03-loans-and-releases.md#11-tests) for loans |
| 4 | Classes, records, releases with flags, constructors, copies, errors. **Done.** | the order of releases is the one that the shared programs state, and no block is left |
| 5 | Unions, absence, fixed arrays, destructuring, constants of them. **Done.** | the shared cases about them |
| 6 | Lists, slices, positions, floats as text, maps and sets, loops over all of these. **Done.** | the shared cases about them, and the cost against programs by hand |
| 7 | Function values, interface values, `Shared`, `Weak`, `Atomic`, `Mutex`. **Done.** | a program with threads from a native file runs under both checkers |
| 8 | Tasks, sequences, async generators, `for await`, `Pending`, the entry that waits. **Done**; the runtime test for two waits on one descriptor and closed pipes covers what the page lists only in part. | the proofs of [part 5](design/lld/05-tasks-and-threads.md#12-tests) |
| 9 | The engine for patterns. **Done**, except `new RegExp`, which waits for slice 11. | the proofs of [part 4](design/lld/04-functions.md#14-tests) for patterns |
| 10 | The reader of packages, native files, `Unknown`, the command. **Done.** | `tsonic-mojo build` builds a program that uses `std` and a small package from pixi |
| 11 | The compiler compiles itself with this backend; the native command | the two proofs at the end of [part 7](design/lld/07-command.md#7-tests) |

## 4. The shared compiler

**What is still asked for.** Everything else that this target asked for is built, and the files that need it use it: `Refusal`, `siteOf` and `unsupported` of `@program/refusal` in `emit`, `project` and `selection`, `Callers`, `Releasing` and `TypeContents` in `layout/layout`, `Stays` in `layout/environment`, `Frames` in `layout/suspended`, `SharedOwners` in `layout/thread`, `lateNesting` in `emit/source`.

| Id | Question | Needed for | State |
| --- | --- | --- | --- |

Built and not used here yet: `Supply` of `@program/supply`, which finds the link of each external function. `selection/links` still compares ids itself and changes in slice 10, together with the links that the reader of packages gives.

**Generics of this version.** `Program` has closed instances only, so most of it needs nothing here.

| Part of the language | What Mojo needs | Cases |
| --- | --- | --- |
| inputs that are copied before the call (`T` with `ImplicitlyCopyable`), `Verified.spare` | `emit/transfer`: no copy if the call only reads it, else a copy | `generics/transfer-bounds`, `functions/parameters` |
| several constructors | `selection/names` gives each a number, `emit/struct` writes `__init__` with `Which[n]`, `emit/call` passes it | `classes/several-constructors` |
| several methods and static functions with one name | nothing beside a number in the name (`selection/names`) | `classes/several-methods`, `generics/static-signatures` |
| default types | nothing | `generics/defaults` |
| types from claims | nothing | `generics/claims` |
| `...xs` as a list of types | nothing: the instance has one input for each | `functions/remaining-arguments`, `generics/matrix-selection` |
| bounds in `typefn`, for a union and for types of numbers | nothing: the instance has the operation of the type that was chosen | `generics/numeric-operators`, `generics/numeric-values`, `code/bounds` |
| `F<_>` | nothing: `F<int32>` is the struct of that type | `generics/kinds`, `generics/type-constructors` |
| `switch` over numbers and texts | nothing: comparisons and branches | `unions/value-cases` |
| `{ ...person, age: 56 }` | nothing: `Unpack` and a literal | `records/literals` |
| `insert`, `...` in a list, `replaceAll` | `emit/list`, `emit/text` | `lists/insert`, `lists/spread` |

## 5. Mistakes in Mojo 1.3.0 and the right form

| Wrong | Right | Why |
| --- | --- | --- |
| `String.with_capacity(n)`, `InlineArray` | `String(capacity_bytes=n)`, `Array[T, N](fill=…)` | names of older versions |
| passing a field of `self` to a `mut self` method of `self` | copy the field to a variable first | two loans of `self` overlap |
| a struct field with `AnyOrigin` | `MutUntrackedOrigin`, or a parameter of the struct | a wildcard origin cannot stand in a field |
| `Copyable & Movable` | `Copyable` | `Copyable` contains `Movable`, and `TrivialRegisterPassable` contains `ImplicitlyCopyable`. Mojo warns, and a warning fails the build of a test. |
| `ImplicitlyCopyable` with an `Array` field and no constructor | `def __init__(out self, *, copy: Self)` by hand | Mojo makes no copy for it |
| `try:` with only a `finally:` whose body leaves, in a function that does not raise | an empty `except` between them (`emit/body`) | Mojo refuses it |
| a call that never returns inside of a `finally` | refuse it (`emit/body`) | the compiler of Mojo ends with a crash |
| a function as a value inside of the functions that it calls | a number, and one function that calls each function directly (`emit/dispatch`, `emit/step`) | Mojo 1.3.0 refuses an address in a circle of functions (P31) |
| a function of the runtime that gives `ref[self]` or `ref[place]` | `ref[Around[origin_of(place).mut]]` | with the exact origin Mojo refuses to move the owner later while a loan with a wildcard lives (P31) |
| `finally` in a function with `deinit self` that uses fields of `self` | a `try` for each step, which keeps the error in `pending` (`emit/ending`) | the fields count as gone there (P31) |
| `_: Which[1]` as an input, `union` as the name of a file | `which: Which[1]`, `arm` | `_` is no name of an input, and `union` is a word of Mojo |
| `lendmut(x) = value` | `lendmut(x)[] = value` | the function gives a pointer |
| moving a slot a second time in one expression, `f(x^, x^)` | a variable for each value (`emit/plan`) | the second read is of a value that is gone |
| `names.find(text) + 1` | `names.find(text).value() + 1` | the result is an `Optional` |
| `MaybeUninit[T]` as a field of a struct that is moved | a move constructor by hand (`runtime/place`) | it is not `Movable` when only `T: Movable` is known |
| `pointer.unsafe_origin_cast[Read]()` from a pointer for change | `unsafe_mut_cast[False]()` before it | the mutability is a part of the type |
| `2 if atomic else 1` as an input of type `UInt32` | `UInt32(2) if atomic else UInt32(1)` | the literals get their type before the input is known. The same holds for `a if x else "text"`. |
| `p[i]` with a pointer | `p[unsafe_offset=i]` | deprecated, and a warning fails the build of a test |
| `match` as a name | `find` | a word of Mojo |
| `groups = search.groups^` when `search` is used later | `swap(a, b)` | a part cannot leave a struct that lives on |
| a value that cannot be copied as `comptime` | a function that makes it, called once (`loop.keep`) | it cannot be used at run time |
| `fs.mojo` beside a folder `fs` | `fs/__init__.mojo` | Mojo finds only one of them |
| `mojo doc` for a single file with `from .other import` | `mojo doc` for the folder with `__init__.mojo`, with `-I` for what it imports | the relative import has no package |
| `-> ref[values] T` for an element of a `List` | `-> ref[values[0]] T` | the elements have an origin of their own |
| `T.MAX`, `StringSpan(text)` as a result with `origin_of(text)` | `T.max`; take `StringSpan[o]` and give it | the bytes of a text have an origin of their own |
| a name that begins with `__`, except `__init__` and `__deinit__` | the documented name | it changes without notice |

`mojo doc FILE` prints everything that Mojo knows about a module of its library.

## 6. Risks

| Risk | What limits it |
| --- | --- |
| Names of Mojo's library change. Between 1.0.0 and 1.3.0 `alloc`, `InlineArray` and several pointer functions did. | every such name stands in one place: `tree/intrinsic` or the runtime |
| Mojo tightens the rules for wildcard origins. 1.3.0 already warns about closures that capture one. | loans are made only in `runtime/place`, and closures for a library only in `emit/library` |
| The optimizer uses "no overlap" of `mut` inputs in a way that the proof does not cover | rule G4; programs with loans run with `-O0`, `-O3` and the address checker and must give the same output. The address checker alone is not enough (P18, P25). |
| A release or a move gets between a loan and its use, because an operation is written later than in core | rule G3 compares the finished statements with the order of core |
| Mojo's own compiler fails on unusual output, as `mojo doc` did once | output stays plain: no parameters except origins, no nested functions except closures for libraries |
| Compile time: 41,000 lines need 28 to 33 s, and 12 s after a change of one function (P13). The compiler itself will have more. | tests join many cases into one program; the steps of patterns are measured before slice 9 is finished |
| A finished program needs four shared libraries of Mojo | Whether they can be linked into the program, and what their license allows, has to be read before a release. It does not change the design. |
| ARM and macOS: the data of `pthread` has another size there | a table for each platform in `runtime/loop` and `runtime/mutex`; until it is tested only Linux x64 is named as supported |

## 7. Points for every target

What came up here and belongs to the shared compiler or to every target. Each point is in the designs that it touches before the code follows.

| Point | Where it is written |
| --- | --- |
| A chain of any length can be released. The release of a type that can contain itself uses no native stack that grows with the depth; order, exactly once and errors are those of nested releases. | here part 3, section 9; the specification and `tsonic-js` through their lanes |
| `Releasing.group` counts every type, also without a hook. A target leaves out what its platform releases by itself. | part 24 of the specification, section 8 |
| A value that is copied by itself has no release in the plan. In a frame it is a field that is valid from the beginning. | part 24, section 6 |
| Closing a chain of tasks in which each one has the next uses the native stack, because each close runs a body. At a great depth the program ends. | here part 5, section 6; `tsonic-js` has the same case |
| `Program.constants()` has to say in which class a constant stands, so that its name in the output can be `Math_PI`. | here part 1, section 6; asked for at the lane that writes the constants of a class |
| `fs.ts` and `fs/promises.ts` can each have a native file. The one of `fs.ts` is then `fs/__init__.mojo`. | here part 6, section 8 |
| The native files of `node-mojo` and `globals-mojo` import each other by flat names. They have to become packages of Mojo with `__init__.mojo`, and a state has to be `Defaultable`. | here part 6, section 8 |
