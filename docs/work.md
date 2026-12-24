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

## 2. Open files

| File | Slice | Left to write | Waits for |
| --- | ---: | --- | --- |
| `src/emit/struct.ts` | 4 | every kind of struct; first a class and a record, then unions, then tables |  |
| `src/emit/build.ts` | 4 | `Begin` and `Complete` | `emit/struct` |
| `src/emit/parts.ts` | 4 | `Unpack`, `UnpackList`, `Split` |  |
| `src/emit/union.ts` | 5 | tests by the tag, `Widen` | `emit/struct` |
| `src/emit/array.ts` | 5 | lists and arrays from elements, filled arrays |  |
| `src/emit/list.ts` | 6 | everything except `count` | `emit/array` |
| `src/emit/map.ts` | 6 | everything that is not one call of the runtime |  |
| `src/emit/text.ts` | 6 | `joinList`, `parse`, `units` |  |
| `src/runtime/text.mojo` | 6 | replacing, trimming, cases, a text from bytes |  |
| `src/runtime/number_text.mojo` | 6 | floats as text, texts as numbers |  |
| `src/emit/closure.ts` | 7 | environments, function values, calls | `emit/struct` |
| `src/emit/view.ts` | 7 | interface values and calls through them | `emit/struct` |
| `src/emit/shared.ts` | 7 | everything except the text of an error and `lock` | `runtime/shared`, `runtime/mutex` |
| `src/runtime/shared.mojo` | 7 | all functions |  |
| `src/runtime/mutex.mojo` | 7 | `lockmutex`, `Guard` |  |
| `src/emit/grant.ts` | 7 | the rules G1 to G7 | `emit/struct`, `emit/view` |
| `src/emit/suspend.ts` | 8 | frames, `step`, waits, items | slices 4 to 7 |
| `src/emit/resume.ts` | 8 | the way back to a point | `emit/suspend` |
| `src/emit/closing.ts` | 8 | `close` of a frame | `emit/suspend` |
| `src/runtime/sequence.mojo` | 8 | all functions | `emit/suspend` |
| `src/runtime/pattern_steps.mojo` | 9 | from a pattern to steps |  |
| `src/runtime/pattern_search.mojo` | 9 | the search | `runtime/pattern_steps` |
| `src/runtime/pattern.mojo` | 9 | the operations | `runtime/pattern_search` |
| `src/emit/pattern.ts` | 9 | inputs that are left out, a replacement with a function | `runtime/pattern`, `emit/closure` |
| `src/runtime/unknown.mojo` | 10 | `unknownnumber`, handles |  |
| `src/emit/unknown.ts` | 10 | all five operations | `runtime/unknown` |
| `libraries/document.ts` | 10 | the reader of `mojo doc` |  |
| `libraries/signatures.ts` | 10 | types and origins as trees |  |
| `libraries/forms.ts` | 10 | forms of inputs and results | `libraries/signatures` |
| `libraries/find.ts` | 10 | `pixi.toml` and `pixi.lock` |  |
| `libraries/describe.ts` | 10 | the description of a package | `libraries/document`, `libraries/forms` |
| `libraries/links.ts` | 10 | links with parameters and conversions | `libraries/describe` |
| `libraries/standard.ts` | 10 | rows with their tests | `libraries/describe` |
| `src/emit/library.ts` | 10 | conversions, functions as inputs | `libraries/links` |
| `command/describe.ts` | 10 | the version of Mojo, native files | `libraries/document` |
| `command/links.ts` | 10 | native files | `command/describe` |
| `test/layout.test.mjs` | 3 | the cases |  |
| `test/libraries.test.mjs` | 10 | the cases | `libraries/describe` |
| `libraries/tool.mojo` | 11 | the platform for the finished command | slice 10 |

What a finished file still refuses: `src/emit/constant.ts` (arrays, lists, objects, functions, patterns), `src/emit/control.ts` (a way out of an outer loop, `for await`), `src/emit/body.ts` (a result of another type that a finalizer replaces), `src/emit/number.ts` (`**`), `src/emit/compute.ts` (a comparison of positions), `src/emit/typing.ts` (tasks and sequences). `src/selection/native.ts` gives no native file yet. `node test/support/cases.mjs` shows how many cases wait for each.

## 3. Slices

A slice ends when nothing of it waits. Slices 2 to 7 are written broadly, one after the other, then all shared cases and programs run once, the failures are collected, and they are corrected by their cause.

| | Contents | Done when |
| --- | --- | --- |
| 1 | Numbers, truth values, texts with `+` and templates, functions, branches, loops, failures, modules, constants of these, external functions. **Done.** | |
| 2 | The shared compiler of today, options of a user, refusals with a place. **Done.** | |
| 3 | Loans in local variables, results and fields. **Written**; loans of unions and the rules G1 to G7 are open. | the programs of [part 3](design/lld/03-loans-and-releases.md#11-tests) for loans |
| 4 | Classes, records, releases with flags, constructors, copies, errors. Errors, flags and releases are written, the structs are open. | the order of releases is the one that the shared programs state, and no block is left |
| 5 | Unions, absence, fixed arrays, destructuring, constants of them | the shared cases about them |
| 6 | Lists, slices, positions, floats as text, maps and sets, loops over all of these | the shared cases about them, and the cost against programs by hand |
| 7 | Function values, interface values, `Shared`, `Weak`, `Atomic`, `Mutex` | a program with threads from a native file runs under both checkers |
| 8 | Tasks, sequences, async generators, `for await`, `Pending`, the entry that waits | the proofs of [part 5](design/lld/05-tasks-and-threads.md#12-tests) |
| 9 | The engine for patterns | the proofs of [part 4](design/lld/04-functions.md#14-tests) for patterns |
| 10 | The reader of packages, native files, `Unknown`. Command, options and manifest are there. | `tsonic-mojo build` builds a program that uses `std` and a small package from pixi |
| 11 | The compiler compiles itself with this backend; the native command | the two proofs at the end of [part 7](design/lld/07-command.md#7-tests) |

## 4. Wishes for the shared compiler

An answer that is the same for every backend is given once, by the shared compiler. The answers stand in part 24 of the specification (tsonic, branch `native-needs`), and those of part 14 in its [section 11](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md#11-what-is-built-and-what-a-target-needs).

| Id | Question | Needed for | Answer |
| --- | --- | --- | --- |
| S1 | nesting for a target that reads when the operation runs | order of reading | built: `lateNesting` |
| S2 | what is filled at each way out, also at a close | frames: Mojo does not know whether a field is filled, also not for a `string` that has no duty | part 24, section 6: built, a value without an end in the plan is a field that is always valid |
| S3 | from where a loan comes | `layout/loan` | built: `LoanFlow` |
| | who made a task or a sequence | a frame in place | part 24, not built |
| | who can start a task, and who reaches one of the constants that the backend names; both with everything that is called or released | the loop as a hidden input | part 24, not built |
| | functions that wait and contain themselves | one block in each circle | part 24, not built |
| | what lives across a suspension beside `live`: flags, the sequence of a loop, the places of a loan that is made again | the fields of a frame | part 24, not built |
| S4 | whether an environment outlives its function, or a second one of the same `ClosureBuild` can be alive when it is made | a block or a struct in the frame | part 24, not built. "Yes" is correct meanwhile and costs a block. |
| S5 | which loans a type contains | origin parameters of structs | built: `TypeContents` |
| | whether an owner of a `Shared` reaches another thread | plain counts | part 24, not built. Atomic counts are correct meanwhile. |
| S6 | the choice of releases, the comparison of links and the runner of the shared cases, which `tsonic-js` has | no second copy here | built: `@program/releases`, `@program/exits`, `@program/supply`, `test/cases/runner.mjs`. `supply` is not used here yet. |
| S7 | owners and views of a library, `uses` of a type parameter, static arguments of external functions, the fact `copies` | descriptions of Mojo packages: without them nearly every struct is left out | in part 14, not built |
| S9 | releases that come back to the same type, also through a function value, an interface value and a `Shared` | deep structures | built: `Releasing.group` |
| S10 | values of `protocol` | results that native code gives later | in part 14, without values. Proposal below. |
| S11 | the tables of Unicode 17.0 as one list: white space, case, simple case folding, the properties of part 19 | `scripts/unicode.mjs` makes `unicode.mojo` from it. Every target gets the same version. | built: `scripts/unicode.mjs` there, and here the script with this name |
| S12 | whether a position belongs to the text of an operation | leaving out the comparison of the texts | decided: the check stays |
| S13 | whether a closed type has a copy | copies of a union after a test | built: `Program.copies` |
| S14 | which requirement of a library interface a slot of a delivery fulfils | a class of the program behind a trait of a library | part 24, not built |
| S15 | a common form for "not supported yet": code, place, name of the feature | refusals of every target that is not finished | not described yet |

**S10, proposed as the first value of `protocol`, "settled by native code":**

1. The result or an error is given once, on any thread. Either side can end first.
2. Another thread can give only a value that may change its thread, or a sign without a value. A result that is bound to the thread of the owner is made, used and released there.
3. The program goes on, closes and releases on the thread where the task was started.
4. Closing ends the wait. An operation that still runs after it keeps no loan of an input. If its outcome can be released only on the thread of the owner, the loop stays until the delivery or until the operation has confirmed that it was stopped. Otherwise the protocol says that the sender may release it.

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
| `lendmut(x) = value` | `lendmut(x)[] = value` | the function gives a pointer |
| moving a slot a second time in one expression, `f(x^, x^)` | a variable for each value (`emit/plan`) | the second read is of a value that is gone |
| `names.find(text) + 1` | `names.find(text).value() + 1` | the result is an `Optional` |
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
| `Callers` needs a second beginning: calls of external functions that the backend marks, because their native function gets the loop or a state of its library. | asked for at Shared, part 24, section 2 |
| `Program.constants()` has to say in which class a constant stands, so that its name in the output can be `Math_PI`. | here part 1, section 6; asked for at the lane that writes the constants of a class |
| `fs.ts` and `fs/promises.ts` can each have a native file. In the output the module of a native file has a flat name. | here part 6, section 8 |
