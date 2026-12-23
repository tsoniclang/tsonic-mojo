# Work for phase 2

Phase 2 begins after this design is approved. The tests run after each slice, not during it. Each slice ends with a commit that builds, passes its tests and removes `(not written yet)` from the files that it adds.

## 1. Slices

| | Contents | Done when | Needs from the shared compiler |
| --- | --- | --- | --- |
| 1 | The old code is removed. Tree, printer, start file, options, manifest, command. Functions, numbers with all checks, text with `+` and templates, branches, loops, failures of the language, one native file for output. The structure test, the runner for cases. | a program of several modules that computes and prints is built by `tsonic-mojo build` and `mojo build` and gives the expected output; all shared cases about numbers and control agree | S1, S6, S8 |
| 2 | Classes, releases with flags, constructors, copies, errors with `try`, `catch`, `finally`, instances | the recorded order of releases agrees with JavaScript in every shared program; no block is left | S5 |
| 3 | Unions, absence, fixed arrays, constants, loans in values and results, classes that contain themselves | the same | S9 |
| 4 | Lists, slices, `split`, text with positions, numbers as text, maps and sets, `for…of` over all of these and `Indexed` | proofs 1 to 3 of part 18 | steps 4 to 6 of part 13, section 12; S11 |
| 5 | Function values, interface values, `Shared`, `Weak`, `Atomic`, `Mutex` | a program with threads from a native file runs under the address checker | S4 |
| 6 | Tasks, sequences, async generators, `for await`, `Pending` | the proofs of part 15, section 4 | S2, S3, S10 |
| 7 | Reader of libraries, links, checks of native files, `Unknown` | a program that uses `std` and a small package from pixi | S7, parts 13 and 14 |
| 8 | Tsumo and the compiler itself with this backend, comparison with programs written by hand | the compiler that was built by Mojo gives the same output as the one on Node | the platform modules for Mojo |

Slices 5 and 6 can change places. Slice 7 needs only slices 1 to 3.

## 2. Choices that need approval

| | Choice | Alternative |
| --- | --- | --- |
| C1 | Mojo 1.3.0 is pinned; a new version replaces it after the tests pass | to follow every version at once |
| C2 | Planned owners are `not Deinitable`, everything else is left to Mojo | our own release for every value |
| C3 | Stored loans have the wildcard origin, structs with loans have one origin parameter | exact origins, which Mojo refuses for programs that our checker accepts |
| C4 | Own form for unions | `Variant` |
| C5 | Own map in insertion order instead of `Dict` | `Dict`, which part 18 names first. It is correct as well, and slower with gaps. |
| C6 | One struct or function for each closed instance | parameters of Mojo, which would need open types in `Program` |
| C7 | Frames of tasks and sequences in place, driven from the outermost task | one block for each task |
| C8 | Tasks go on only on the thread that drives them | on any thread, with locks and atomic counts |
| C9 | The build needs our options; the output refuses to compile without them | results of floats that differ from the other targets |
| C10 | The runtime is copied as source | a compiled package for each version of Mojo |

## 3. Open questions

1. **Passing on a finished program.** It needs four shared libraries of Mojo, 6.2 MB. Whether they can be linked into the program, and what their license allows, has to be read before a release. It does not change the design.
2. **ARM and macOS.** The runtime uses `pthread` functions, whose data has another size there. The sizes will be a table for each platform.
3. **Compile time.** The compiler itself will have more than 40,000 lines, so a full build takes at least half a minute. Tests join many cases into one program.
4. **Large values as inputs.** `owned` inputs are moved, which copies the bytes of a large struct. Mojo passes them by address inside, but this was not measured.

## 4. Risks

| Risk | What limits it |
| --- | --- |
| Names of Mojo's library change. Between 1.0.0 and 1.3.0 `alloc`, `InlineArray` and several pointer functions did. | every such name stands in one place: `tree/intrinsic` or the runtime |
| The optimizer uses "no overlap" of `mut` inputs in a way that our checker does not guarantee | programs with loans run with `-O3` and with the address checker and must give the same output |
| Mojo's own compiler fails on unusual output, as `mojo doc` did once | output stays plain: no parameters except origins, no nested functions except closures for libraries |
