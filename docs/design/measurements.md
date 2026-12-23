# What was run and measured

2026-12-23, Mojo 1.3.0 (build 421b1046), Linux, 24 cores, builds and programs on 8 of them, limited to 8 GB. Times are nanoseconds for one operation with `-O3`. Other work ran on the same computer, so differences below about 15 % mean nothing. The programs are in `.temp/mojo/p` of the worktree and not in Git; the ones that show a rule of the design become tests of the runtime or of the output.

| | Question | Result |
| --- | --- | --- |
| P1 | releases | Mojo refuses a forgotten or double release of a `not Deinitable` type on every way: end, early return, loop, error. An owner behind a flag works with storage that is given up explicitly. Its size is that of the value and a `Bool`. Mojo frees an automatic value after its last use, not at the end of the scope. |
| P2 | loans | `two(l[0], l[1])` with two `mut` inputs is refused; with the wildcard origin it runs. Two halves of a list as two `Span` run. A field with the wildcard is refused; a parameter of the struct bound to it works, also inside other structs and lists. It keeps the source alive. With an untracked origin the source was freed before the loan was read. |
| P3 | order | `a + bump(a)` = 12 where Tsonic requires 2; the same for inputs, fields and texts. `(a + 0) + bump(a)` and `Int32(a) + bump(a)` = 2. |
| P4 | numbers and text | `-7 // 2` = -4. Addition and negation wrap. `Int32(3e10)` = 0, `Int32(nan)` arbitrary, `UInt8(300.0)` = 48. `5.5 % -2.0` = -0.5. `1e20` prints as `1e+20`, `1e-7` as `1e-07`, `100.0` as `100.0`. `"ΑΣ".lower()` = `ασ`. `strip` leaves U+00A0 and U+2003. `"ß".upper()` = `SS`. Division: see [bodies.md](bodies.md). |
| P5 | options | `a * a - a * a` is 5.55e-17 by default and 0 with `--fp-mode contract=off`. `comptime assert is_defined[…]()` stops a build without our option. |
| P6 | blocks | `malloc` sees nothing. Replacing `KGEN_CompilerRT_AlignedAlloc` and `KGEN_CompilerRT_AlignedFree` counts each block, and a lost one is found. The address checker works; it reported no lost block by itself. |
| P7 | modules | circles of imports, also with classes that refer to each other; folders without `__init__.mojo`; a start file outside of the package; a native file through a link to its folder, with a relative import in it, and a folder name in backticks. |
| P8 | access | sum of a list 0.00002 with all three forms (the compiler solved the loop, so this only shows that nothing prevents it); `a[i] += b[i]` 0.285 ours, 0.285 by hand. Function value 1.13; 0.23 if the function that takes it is inlined; a closure as a parameter is removed completely. |
| P9 | layout | own union with a tag 32 bytes, `Variant[String, Int32]` 32, `Optional[String]` 24, `Optional[Int32]` 8, `Optional` of our box 16. An arm that cannot be copied cannot be moved out of `union` by `case`. Table of functions in static memory works. Constructor that fails after each field: right releases. Array of owners taken apart works. Order of `Dict` after removing and adding again is right. Maps: see [values.md](values.md). |
| P10 | errors and counts | typed failure, every second call 1.64, `Error` 4.37; a call that can fail and does not 1.54, one that cannot 1.58. Atomic up and down 3.33, `ArcPointer` 3.29, long `String` 3.18, constant `String` 0. |
| P11 | suspension | see the two tables in [suspension.md](suspension.md). Generator with `finally`: end, `break`, error, nothing started. Async generator in the frame of its loop: end, waits, `break`, error, close before the start, at an `await` and with an item that was not taken, 100,000 ready items. All with the address checker, each cleanup once, no block left. |
| P12 | instances | 800 functions of 20 lines: as closed instances 12.8 s, 0.87 GB, 252 KB of code; as one function with a parameter 12.0 s, 0.70 GB, 137 KB. With 100 functions 2.9 s against 4.0 s. The closed form had types with different field names, so Mojo could not join equal functions. |
| P13 | compile time | 41,248 lines in 2,500 functions with owners, failures and loops: `-O0` 28.0 s and 3.1 GB, `-O1` 31.1 s and 1.1 GB, `-O3` 32.8 s and 0.9 GB. After a change of one function with the cache of Mojo: 12.1 s. A program with one line: 3.2 s. |
| P14 | stack | recursion 100,000 deep ran. |
| P15 | threads | `pthread_create` with a function of Mojo works. 1,000 results from new threads that wake a waiting thread: 21.2 µs each. Lock with its owner: taken twice is noticed; take and give 3.55. |
| P16 | libraries | `mojo doc` reads a compiled package in 0.44 s. It omits names that begin with `_`. It crashed for a module that passes on names of a compiled package. A variable with an exact function type chooses the overload with this signature. A closure around a function value is accepted by a library. Errors of type `Error` and of an own type give their text. Two versions of a package: the first folder is taken, without a message. |

## Not measured yet

- A program of real size. That needs the backend.
- Closed instances against parameters for functions that are larger or used with more types.
- `Position` with and without its text, and the loop over a text.
- A mutex with several threads that wait.
- ARM and macOS.
