# Design of the target Mojo

State: proposal of 2026-12-23, corrected after the reviews of the same day (letters A-413 to A-415). No product code exists for it. The code that is in this repository today belongs to an older design and is removed by the first commit of the work described in [work.md](work.md).

| File | Contents |
| --- | --- |
| [HLD.md](HLD.md) | what the backend is, the choices that everything follows from, the steps |
| [output.md](output.md) | directory structure, tree, printer, runtime, selection, project, command, tests |
| [values.md](values.md) | how each type is represented, and what the runtime contains |
| [bodies.md](bodies.md) | operations, order of reading, loans, releases, errors, control, closures |
| [suspension.md](suspension.md) | tasks, sequences, async generators, threads |
| [libraries.md](libraries.md) | reading Mojo packages, links, native files |
| [shared-compiler.md](shared-compiler.md) | what the shared compiler lacks or should change for this target |
| [measurements.md](measurements.md) | what was run and measured with Mojo 1.3.0 |
| [work.md](work.md) | slices of the work, open questions, risks |

## Coverage of the coming language

Every feature of parts 9, 11 and 13 to 18 of the shared compiler (branch `modules-frontend`, commit b3d7d9966). "Ran" means that a small program written by hand in the planned form was built and gave the right result. "Measured" means that its time or size is in [measurements.md](measurements.md). "Designed" means that nothing was run. No row has product code.

| Feature | Form in Mojo | Section | State | Open |
| --- | --- | --- | --- | --- |
| **Loops** | | | | |
| `for…of` over `T[N]`, `T[]`, `Slice` | index without a check | bodies 7 | measured (P8) for lists | |
| over `string` | next place in the UTF-8 bytes | bodies 7 | designed; Mojo's iteration over characters ran | speed |
| over `Map`, `Set` | next entry that is not a gap | bodies 7, values 2 | measured (P9) | C5 |
| over a class with `Indexed` | `count()` once, `at(i)` gives a pointer and can fail | bodies 7 | designed | |
| over `Sequence` | `step()` and `take()` | bodies 7, suspension 5 | measured (P11) | S3: which generator it is |
| leaving it: `break`, `return`, error | item first, then `close` once | bodies 7 | ran for `break` and error (P11); `return` designed | |
| **Suspension** | | | | |
| generators, `yield*` | frame with `step`, written loops kept | suspension 1, 2; bodies 7 | measured; `yield*` designed | S2 |
| async functions | registered with the loop of the thread; frame in a block, or in the frame of the caller if nobody can tell the difference | suspension 3, 4 | measured (P11, P17) | S3, S12; queue or at once: Jeswin |
| a task that is not awaited yet | goes on by itself | suspension 3, 4 | ran (P17) | |
| async methods and arrows | receiver or environment is an input of the first part | suspension 7 | designed | |
| async generators, `for await`, close | one frame, `step` gives waits, item or end | suspension 6 | ran, every state of part 15 (P11) | |
| waiting for a library | `Pending` and `Sender`, only from native code | suspension 4 | ran with threads, also a close against a late result (P15, P17) | S10; async functions of Mojo cannot be described |
| **Errors** | | | | |
| `error.message` | copy of the text in `Failure` | bodies 8 | ran | S8 |
| error of a library | `except` around the call, text of the error | bodies 8, libraries 2 | ran (P16) | |
| **Arrays** | | | | |
| `int32[3]` | `Array[Int32, 3]` in place | values 2 | ran, also with owners (P9) | |
| `int32[]` | `List[Int32]` | values 2 | measured (P8) | |
| `Slice`, `mut<Slice>`, `split` | `Span` with the wildcard origin for reading or for change | values 3, bodies 9 | ran (P2, P18) | S3: loan flow |
| loans in fields, captures, results | `Pointer`, reading and change apart | values 3 | ran (P2, P18) | S3: loan flow |
| `Index<N>` | `UInt32`, no check for `T[N]` | values 2 | designed | |
| **Text and maps** | | | | |
| text functions | `String`; own `upper`, `lower`, `trim`, numbers as text | values 2 | Mojo's functions ran, ours designed | |
| `Position` | text and byte offset, or the offset alone | values 2 | designed | speed |
| `Map`, `Set` | own map in order | values 2 | measured (P9) | C5 |
| **Values and abilities** | | | | |
| `comptime`, static parameters | finished in the shared compiler; parameter for a library | values 7, libraries 6 | ran for a library (P16) | |
| `Movable`, `Copyable` | trait `Movable`; own copy function | values 7 | ran | |
| `Sendable`, `Shareable` | nothing is written | values 7 | designed | |
| `Shared`, `Weak` | block with two counts | values 2 | counts measured (P10); `Weak` designed | atomic until S5 has a proof |
| classes that contain themselves | a box; released with a list of pending work | values 2 | measured (P19) | S9 |
| `Atomic` | `Atomic[T]` | values 7 | ran | |
| `Mutex`, `using` | word with the owner; guard is a planned value | values 2 | measured without a second thread (P15) | several threads that wait |
| **Libraries** | | | | |
| `Unknown` | struct of the runtime with a tag | values 7 | designed | no Mojo library gives one by itself |
| handles | no general sign for them in Mojo | libraries 4 | finding | S7 |
| copies of plain values that cross | none needed: both sides have the same types, and an input is lent or moved | libraries 4 | designed | S7 |
| functions as inputs | a small closure around the function value | libraries 4 | ran (P16) | |
| **Modules** | | | | |
| `wantedModules`, `describeModule`, `declareItem`, `stateRequires` and the other statements, `omitItem`, `omittedInput`, `omittedKind` | answered by the reader from `mojo doc` | libraries 5, 8 | reading ran (P16), answers designed | `protocol` |
| ids and links | id from the signature, exact choice of the overload | libraries 6 | ran for functions (P16) | methods with equal overloads |
| native files | compiled in place through a link to the folder | output 5, libraries 7 | ran (P7) | |
| files for one target, ambient modules, installed packages | finished before the backend | libraries 8 | nothing to do | |

## Findings: what Mojo 1.3.0 cannot do as specified

None of these changes a rule of the language.

| | Finding | Shown by | Consequence |
| --- | --- | --- | --- |
| F1 | Asynchronous functions of a Mojo library cannot be used. The type of a coroutine is private, `__await` is marked unstable. | the release notes of 1.1 and 1.2; not tried | they are left out with this reason; native code uses `Pending` |
| F2 | Two versions of one library cannot be in one program. Mojo takes the first one without a message. | P16 | the target refuses the program |
| F3 | A type of a library cannot be proved to be plain data or a handle. Private fields are not listed. | P16 | such a type is an owner; copying needs S7 |
| F4 | Operands are read late, with every part of their place. | P3 | S1 |
| F5 | `lower` and `strip` of Mojo do not follow part 18. | P4 | own functions with tables |
| F6 | Floats are contracted by default, against the rules in VALUES. | P5 | the output refuses to compile without our option |
| F7 | With a wildcard origin Mojo checks neither overlap nor the life of the owner. | its manual, P18 | the backend checks rules of its own before it prints |
| F8 | An input of a small type is passed by value, so a loan of it does not refer to the variable of the caller. The address checker does not report the error. | its manual, P18 | such inputs are declared with `ref` |
| F9 | There are no variables outside of functions. | Mojo refuses one: "global variables are not supported" | the loop is a hidden input (S3) |
| F10 | Nothing says that a function of a library is safe to call. Subscripts of its containers are checked by default, and the option `ASSERT=none` removes the check. | its documentation, P16, P20 | the call has to be acknowledged, unless the package has written rules or the function is in our list for Mojo's own library ([libraries.md](libraries.md), section 5) |

The shared compiler is described in `spec/current` of the repository tsonic: `HLD.md` and the parts `lld/00` to `lld/18`. "Part 14" in these files means `lld/14-descriptions.md`. Numbers such as P9 refer to rows in [measurements.md](measurements.md), and numbers such as S1 to [shared-compiler.md](shared-compiler.md).

A decision is written here first and then in code. A file is added, moved or renamed in [output.md](output.md) first.
