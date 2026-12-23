# Work for phase 2

The tests run after each slice, not during it. Each slice ends with a commit that builds, passes its tests and removes `(not written yet)` from the files that it adds.

## 1. Slices

| | Contents | Done when | Needs from the shared compiler |
| --- | --- | --- | --- |
| 1 | The old code is removed. Tree, printer, start file, options, manifest, command. Functions, numbers with all checks, text with `+` and templates from texts, integers and truth values, branches, loops, failures of the language, one native file for output. The structure test, the runner for cases. | a program of several modules that computes and prints is built by `tsonic-mojo build` and `mojo build` and gives the expected output; all shared cases about numbers and control agree | S1, S6, S8 |
| 2 | Classes, releases with flags, constructors, copies, errors with `try`, `catch`, `finally`, instances | the recorded order of releases agrees with JavaScript in every shared program; no block is left | S3 (loan flow), S5 |
| 3 | Unions, absence, fixed arrays, constants, loans in values and results, classes that contain themselves | the same | S9 |
| 4 | Lists, slices, `split`, text with positions, numbers as text, maps and sets, `for…of` over all of these and `Indexed` | proofs 1 to 3 of part 18 | steps 4 to 6 of part 13, section 12; S11 |
| 5 | Function values, interface values, `Shared`, `Weak`, `Atomic`, `Mutex` | a program with threads from a native file runs under the address checker | S3 (who can start a task), S4, S5 (`Shared`) |
| 6 | The loop, tasks, sequences, async generators, `for await`, `Pending` | the proofs of part 15, section 4; the programs of P17 | S2, S3, S10, S12 |
| 7 | Reader of libraries, links, checks of native files, `Unknown` | a program that uses `std` and a small package from pixi | S7, parts 13 and 14 |
| 8 | Tsumo and the compiler itself with this backend, comparison with programs written by hand, `libraries/tool.mojo` and the native command | the compiler that was built by Mojo gives the same output as the one on Node; the installed command reads a real package and builds a program where no Node is found ([output.md](output.md), section 7) | the platform modules for Mojo |

Slices 5 and 6 can change places. Slice 7 needs only slices 1 to 3.

## 2. Choices

All were approved in the reviews of 2026-12-23, C3, C7 and C8 in the form below.

| | Choice | Alternative |
| --- | --- | --- |
| C1 | Mojo 1.3.0 is pinned; a new version replaces it after the tests pass | to follow every version at once |
| C2 | Planned owners are `not Deinitable`, everything else is left to Mojo | our own release for every value |
| C3 | Stored loans have a wildcard origin, one for reading and one for change. Structs with loans have a parameter for each of the two that they contain. `emit/grant` checks the rules G1 to G7 before anything is printed. | exact origins, which Mojo refuses for programs that our checker accepts |
| C4 | Own form for unions | `Variant` |
| C5 | Own map in insertion order instead of `Dict` | `Dict`, which part 18 names first. It is correct as well, and slower with gaps. |
| C6 | One struct or function for each closed instance | parameters of Mojo, which would need open types in `Program` |
| C7 | Each task is registered with the loop of its owner and goes on by itself. Its frame lies in the frame of the caller only if nobody can tell the difference. | every task in a block: 176 to 194 ns against 50 ns for five nested ones |
| C8 | A task goes on, is closed and is released on the thread on which it was started. Other threads send a token, or a value that may change its thread. | on any thread, with locks and atomic counts |
| C9 | The build needs our options; the output refuses to compile without them | results of floats that differ from the other targets |
| C10 | The runtime is copied as source | a compiled package for each version of Mojo |

## 3. Open questions

**For Jeswin**
- S9: whether releases of any depth are promised.
- Whether a task is bound to its thread.
- Whether `await` of a result that is there already goes on at once or through the queue. The program can see the difference. This design keeps the queue, as on JavaScript. For five nested functions the queue costs 50 ns, going on at once 25 to 44 ns.

**For this work**

1. **Passing on a finished program.** It needs four shared libraries of Mojo, 6.2 MB. Whether they can be linked into the program, and what their license allows, has to be read before a release. It does not change the design.
2. **ARM and macOS.** The runtime uses `pthread` functions, whose data has another size there. The sizes will be a table for each platform.
3. **Compile time.** The compiler itself will have more than 40,000 lines, so a full build takes at least half a minute. Tests join many cases into one program.
4. **Large values as inputs.** `owned` inputs are moved, which copies the bytes of a large struct. Mojo passes them by address inside, but this was not measured.

## 4. Risks

| Risk | What limits it |
| --- | --- |
| Names of Mojo's library change. Between 1.0.0 and 1.3.0 `alloc`, `InlineArray` and several pointer functions did. | every such name stands in one place: `tree/intrinsic` or the runtime |
| The optimizer uses "no overlap" of `mut` inputs in a way that our checker does not guarantee | rule G4 asks for a proof for each pair; programs with loans run with `-O0`, `-O3` and the address checker and must give the same output. The address checker alone is not enough (P18). |
| A release or a move gets between a loan and its use, because an operation is written later than in core | rule G3 is asked of the finished statements and not of core |
| Mojo's own compiler fails on unusual output, as `mojo doc` did once | output stays plain: no parameters except origins, no nested functions except closures for libraries |

## 5. Slice 1 handover

This checkpoint updates the backend from 66ede15 to work with the shared compiler at fee1b9a18. Rebuild the shared compiler first. The original 251 runnable programs still pass. A constant slice expression brings the total to 252. The other 412 programs include 31 new map cases and 11 new slice cases.

### A. The source of a body

Only `src/emit/source.ts` asks the shared compiler about delayed reads. Keep
`new Source(program: Program, layout: Layout, code: Verified)`. It keeps
`program` for row access. The query is
`lateNesting(contents: TypeContents, code: Verified): Nesting` with
`layout.contents`. Keep the extra restrictions on temporary roots of named
loans and on pins in `nested(id: SlotId): boolean`. The decision to nest is
made once per body. A new shared operation that is still missing here must
reach an explicit unsupported operation error. Never skip it.

For example, if a call reads a value and a later input mutates its place,
the output must keep the old value in a local before the mutation. Folding
the read into the call would observe the new one. Preserve the order of
effects, any failing operation, and the verified release edges. Keep
`Call.inputs` in physical order. A method already includes the receiver at
position zero. Only the interpretation of an origin uses the separate
`receiver` bit. This change introduces no new representation or release.

### B. Shared case admission

`test/cases.test.mjs` owns selection and comparison. Keep
`compile(content) -> { files, exports, calls }`, then
`runJoined(outputs)` and `compareCalls(expected, found)`. Classify each case
with calls once by its full corpus name. Run every case that compiles, even
when its name was pending. The sorted UTF-8 lines of `test/pending.txt` give
exactly the named cases blocked on a later slice. Compare sorted arrays,
including multiplicities. A newly blocked case, an obsolete exemption, a
duplicate, or a missing pending program fails the check. The shared
compiler checks the full corpus inventory. Unknown errors, native
build failures and wrong output always fail. An increase in the number
running cannot compensate for a lost case.

Record these names independently from the pre-change compiler and compare
them to the candidate before accepting the first list. In particular all 251
running names from ddd9c8f21 must still run. Review any renamed case against
its original inputs. A new pending name must have a reason in a later slice.
For example, if A ran and B was pending, exchanging A and B must fail even
though one program still runs. Exercise this by changing the input list in
scratch space. Never regenerate the list as part of a test run. Delete the
list and the exception path when no cases remain pending.
