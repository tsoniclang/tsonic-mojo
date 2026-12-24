# Work

The order in which the backend is built, and what has to be corrected or answered before. The design does not depend on this page, which goes away when the work ends.

## 1. Slices

A slice ends with a commit that removes `(not written yet)` from the files that it adds. Slices 2 to 7 are written one after the other and tested together: until then the last column says "not tested", and so does the commit. Then all shared cases and programs run once, the failures are collected, and they are corrected by their cause.

| | Contents | Done when | Needs |
| --- | --- | --- | --- |
| 1 | Numbers with all checks, truth values, texts with `+` and templates, functions, branches, loops, failures of the language, several modules, constants of these, external functions. **Done.** | | |
| 2 | The corrections of [section 2](#2-corrections-of-the-code). The code works with the shared compiler of the specification that the design describes. | every shared case is emitted or refused with MOJO_UNSUPPORTED at a place; the cases run with the options of a user; the 252 cases of today still run | |
| 3 | Loans in local variables, results and fields: `layout/loan`, `emit/grant`, `runtime/place`, loans of unions | the programs of [part 3](design/lld/03-loans-and-releases.md#11-tests) for loans | |
| 4 | Classes, records, releases with flags, constructors, copies, `throw`, `try`, `catch`, `finally` | the order of releases is the one that the shared programs state, and no block is left | `Releasing` of part 24, for types that contain themselves |
| 5 | Unions, absence, fixed arrays, destructuring, constants of them, and the struct `Loop` with the constants that are made once | the shared cases about them | `Callers` |
| 6 | Lists, slices, `split`, text with positions, floats as text, maps and sets, `for…of` over all of these and `Indexed` | the shared cases about them, and the cost against programs by hand | S11 |
| 7 | Function values, interface values, `Shared`, `Weak`, `Atomic`, `Mutex` | a program with threads from a native file runs under both checkers | `Stays`, `SharedOwners`, `Callers`. The careful answer is correct meanwhile. |
| 8 | The loop, tasks, sequences, async generators, `for await`, `Pending`, the entry that waits | the proofs of [part 5](design/lld/05-tasks-and-threads.md#12-tests); tasks of their own that go on at once are measured | S2, S3, S10 |
| 9 | The engine for patterns | the proofs of [part 4](design/lld/04-functions.md#14-tests) for patterns | S11, slices 6 and 8 |
| 10 | Manifest, options, command, reader of packages, native files, `Unknown` | `tsonic-mojo build` builds a program that uses `std` and a small package from pixi | S7, S10 |
| 11 | The compiler compiles itself with this backend; the native command | the two proofs at the end of [part 7](design/lld/07-command.md#7-tests) | |

Slices 7 and 8 can change places; `Loop` is there from slice 5. Slice 10 needs slices 2 to 8: native files use `Pending` and `Sender`, and a loop over a library is a `Sequence`.

**Slice 2 in detail.** What the newer compiler asks for:

| Change | Where |
| --- | --- |
| `OpenCompute` and `Quoted` are internal errors | `emit/compute`, `emit/body` |
| a slot can be without a name, and a field without an origin | `emit/source`, `selection/diagnostic` |
| the role `constantSlot`; `InstanceKey.quotes`; the third part of `ModuleKey`, a file for a target | `emit/source`, `selection/modules` |
| the owner of a closure is an instance | `selection/names` |
| `spares`: operations without an output | `emit/source` |
| `Find.misses`, `Advance.waits`, `SharedStep`, `Unpack`, `UnpackList`, `Split`, records and patterns are refused with their place | the file that will write them |

## 2. Corrections of the code

| File | Today | Design |
| --- | --- | --- |
| `emit/operand` (`give`), `emit/transfer` (`lend`) | **Wrong program without a message.** `let p: mut<int32> = a; p = 5;` becomes `var p: Int32 = a` and `p = 5`, so the caller sees no change. The same with a `string`, and when `p` is passed on. | a pointer ([part 3](design/lld/03-loans-and-releases.md#3-which-form-a-loan-gets)). Until slice 3 every slot with a loan that needs a variable is refused with MOJO_UNSUPPORTED. This comes first. |
| `test/support/join.mjs` | builds the shared cases only with `-I`, so `a * b + c` is rounded once in them | the options of [part 1](design/lld/01-output.md#9-files-of-a-build) |
| `emit/compute`, `call`, `body`, `text`, `place`, `constant`, `layout/shape` | `throw new Error("… not written yet")` without code and place | MOJO_UNSUPPORTED with the place and the name of what is missing |
| `emit/constant` | calls a pattern "a constant of a template" | MOJO_UNSUPPORTED: a regular expression |
| `selection/diagnostic` | MOJO_LINK and MOJO_EXPORT | five codes ([HLD, section 5](design/HLD.md#5-limits-and-refusals)) |
| `project/options` | the comment gives the results of other targets as the reason for `contract=off` | the reason is VALUES.md: each operation rounds once |
| `test/cases.test.mjs` | the comment names `docs/design/work.md` | `docs/work.md` |
| `test/structure.test.mjs` | checks neither the links between the pages of `docs` nor their length | both ([part 8](design/lld/08-tests.md#5-structure)) |

A renamed file changes the list of [part 1](design/lld/01-output.md#1-directory-structure) in the same commit.

**Open: a hang that has no explanation yet.** `test/runtime/loop.mojo` passes with `-O3`, `-O1` and the thread checker (25 runs each for the first two, one for the last). Built with `--sanitize address` most runs do not end: 8 of 12. A stack of such a run shows the four threads of the pool in `pthread_cond_wait`, the queue empty, and the main thread in `pthread_mutex_lock` of the pool in `Loop.work`, although the lock is free and has no owner. The same exchange in C ends in every run, also with the address checker, and turning off the futex table that Linux keeps for each process changes nothing. The cause has to be known before slice 8 begins.

## 3. Wishes for the shared compiler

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
| S6 | the choice of releases, the comparison of links and the runner of the shared cases, which `tsonic-js` has | no second copy here | in part 0, to be moved |
| S7 | owners and views of a library, `uses` of a type parameter, static arguments of external functions, the fact `copies` | descriptions of Mojo packages: without them nearly every struct is left out | in part 14, not built |
| S9 | releases that come back to the same type, also through a function value, an interface value and a `Shared` | deep structures | `Releasing.group`, part 24 |
| S10 | values of `protocol` | results that native code gives later | in part 14, without values. Proposal below. |
| S11 | the tables of Unicode 17.0 as one list: white space, case, simple case folding, the properties of part 19 | `scripts/unicode.mjs` makes `unicode.mojo` from it. Every target gets the same version. | not described yet |
| S12 | whether a position belongs to the text of an operation | leaving out the comparison of the texts | decided: the check stays |
| S13 | whether a closed type has a copy | copies of a union after a test | built: `Program.copies` |
| S14 | which requirement of a library interface a slot of a delivery fulfils | a class of the program behind a trait of a library | part 24, not built |
| S15 | a common form for "not supported yet": code, place, name of the feature | refusals of every target that is not finished | not described yet |

**S10, proposed as the first value of `protocol`, "settled by native code":**

1. The result or an error is given once, on any thread. Either side can end first.
2. Another thread can give only a value that may change its thread, or a sign without a value. A result that is bound to the thread of the owner is made, used and released there.
3. The program goes on, closes and releases on the thread where the task was started.
4. Closing ends the wait. An operation that still runs after it keeps no loan of an input. If its outcome can be released only on the thread of the owner, the loop stays until the delivery or until the operation has confirmed that it was stopped. Otherwise the protocol says that the sender may release it.

## 4. Risks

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

## 5. Points for every target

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
