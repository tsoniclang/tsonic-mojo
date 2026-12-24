# High-level design

## 1. Task

The backend turns a checked `Program` of the shared compiler into modules of Mojo, which `mojo build` makes into a native program. `Program` is closed: no open type, no choice of an overload, no decision about ownership is left. The backend decides how a value is represented in Mojo and how each operation is written. It never decides whether a program is right, when something is released, or whether something is copied, moved or lent.

**First condition: native first.** The backend uses the types, the memory, the scheduling, the threads, the errors and the calls of the platform. Nothing stands above native correctness and performance. It does not imitate JavaScript, Node or another target. Where the platforms differ and the specification does not fix the result, the result of this platform is right, and a program must not rely on it. A form of our own exists only where the platform cannot give what the specification fixes, or for a technical reason that section 3 names.

For Mojo this means:

| | Native |
| --- | --- |
| types | `Int32`, `String`, `List`, `Array`, `Span`, `Optional`, structs in place |
| memory | values in place; Mojo frees a value after its last use; no collector |
| scheduling | a task that can go on goes on at once; the loop only waits for what comes from outside |
| threads | those of the operating system and of Mojo's library; atomic operations of Mojo |
| errors | `raises` with a typed error |
| calls | functions of Mojo with their conventions for reading, changing and owning |

**Version.** Mojo 1.3.0 of 2026-12-17. It is pinned, and a newer version replaces it after all tests have passed with it. There is one version at a time and no code for older ones. Only names that the manual or the documentation of the library describes are used. Names that begin with `__`, such as `__mlir_op`, are not used, because Mojo states that they can change.

The language is described in the [specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/README.md) of the shared compiler. "Part 14 of the specification" is its low-level design with this number, and "part 4" alone is a part of this design. Ids such as P9 are rows of the [measurements](measurements.md).

## 2. From Program to the native program

    Program -> selection -> layout -> emit -> tree -> printer -> modules of Mojo -> mojo build -> program

| Step | Folder | Gives | Part |
| --- | --- | --- | --- |
| what is emitted, into which file, under which name, with which link | `src/selection` | links, modules, names | [1](lld/01-output.md) |
| how each type and each loan is represented | `src/layout` | types of Mojo | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md) |
| operations to statements; then the rules for loans are checked | `src/emit` | a tree for each module | [3](lld/03-loans-and-releases.md), [4](lld/04-functions.md), [5](lld/05-tasks-and-threads.md) |
| Mojo as data | `src/tree` | | [1](lld/01-output.md#4-tree) |
| text | `src/printer` | the text of each module | [1](lld/01-output.md#5-printer) |
| the order of the steps, start file, options, manifest | `src/project` | the files | [1](lld/01-output.md#9-files-of-a-build) |
| modules in Mojo that a program gets if it uses them | `src/runtime` | | [1](lld/01-output.md#7-runtime) |
| reading Mojo packages | `libraries` | descriptions and links | [6](lld/06-libraries.md) |
| the command line | `command` | | [7](lld/07-command.md) |

The [tests](lld/08-tests.md) are part 8.

    export function half(a: mut<int32>): int32 {        def half(mut a: Int32) -> Int32:
        a = a / 2;                                           a = quotient(a, 2)
        return a;                                            return a
    }

`/` needs no check for zero here, because `Program` says that it cannot fail. `quotient` is a function of the runtime, because `//` of Mojo rounds down.

**Two compilers check the ownership.** The shared compiler proves the plan of releases. For every type with a planned release Mojo checks the printed plan again: a forgotten release, a double release and a use after a move are errors of `mojo build` (P1). Loans are different: with a wildcard origin Mojo does not check whether a loan outlives its source. The shared compiler has proved it, and `emit/grant` checks that the output still keeps to the proof ([part 3](lld/03-loans-and-releases.md#5-checks-of-loans)).

**The same structure as the other targets.** The folders, their order, the headings of the design and the names of files with the same task are those of `tsonic-cil`. When a file changes its owner, one representative operation is followed through all targets, for example a write that replaces a resource: its release list comes from the checked operation, layout says how the resource is stored, emit orders release and store, the printer only prints.

## 3. Native forms

| Subject | Form | Reason | Part |
| --- | --- | --- | --- |
| instances | one struct or function for each closed instance | Mojo makes one copy for each instance as well (P12) | [2](lld/02-values.md#2-the-form-of-each-type) |
| classes, records, arrays, unions, function and interface values | in place. A block is used only for lists, texts, maps, `Shared`, classes that contain themselves, tasks that can go on while their caller does something else, and environments that outlive their function. | the same as by hand | [2](lld/02-values.md) |
| releases that a program can see | a struct with `not Deinitable` and the printed plan of `Program` | Mojo releases after the last use and not at the end of the scope, which would be too early (P1) | [3](lld/03-loans-and-releases.md#7-releases) |
| all other values | released by Mojo | nobody can see when | [3](lld/03-loans-and-releases.md#7-releases) |
| a loan as an input | a reference: `x: T`, `mut x: T` | native | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a number | the value | nobody can change the place meanwhile, and a number has no address that a program can see | [3](lld/03-loans-and-releases.md#3-which-form-a-loan-gets) |
| a loan for reading of a function or an interface value | its two pointers, as a value | A class can be lent as an interface where no interface value is stored (P26). | [4](lld/04-functions.md#7-interface-values) |
| a loan for reading of a union | the union of the loans of its arms: a tag and a pointer to the arm, `Optional[Pointer[V]]` for `V \| null` | A loan of `A` becomes one of `A \| B` without a copy, so the object keeps its address (P26). | [3](lld/03-loans-and-releases.md#4-loans-of-unions) |
| any other loan in a variable, a field, a capture, a result | a `Pointer` with a wildcard origin, one for reading and one for change | exact origins refuse programs that are proved, such as `swap(row[i], row[j])`. The machine code is the same (P8). | [3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan) |
| absence | `Optional` | native | [2](lld/02-values.md#4-absence-and-unions) |
| errors | `raises Failure` | a typed error of Mojo | [4](lld/04-functions.md#11-errors) |
| `await` of a task that has ended | the body goes on at once | native, and faster than a queue: 25 to 44 ns against 50 ns for five nested functions (P17) | [5](lld/05-tasks-and-threads.md#4-await) |
| frames | in the frame of the caller if nobody can tell the difference, else in a block | five nested ones in one frame need no block (P17) | [5](lld/05-tasks-and-threads.md#3-where-a-frame-lies) |
| constants made of numbers, and patterns | `comptime` values in static memory | native | [2](lld/02-values.md#11-constants) |
| constants with texts or lists | made once, kept by the loop of the thread | Mojo puts only values without a pointer into static memory (P28) | [2](lld/02-values.md#11-constants) |
| the runtime | source that is copied | a compiled package works only with one version of Mojo | [1](lld/01-output.md#7-runtime) |

**Forms of our own**

| Own form | Native type not used | Reason |
| --- | --- | --- |
| `Failure` | `Error` | It has the place in the source, which an uncaught error has to print. It is also faster: 1.6 against 4.4 ns (P10). |
| floats as text | `String(x)` | Part 18 of the specification, section 1, fixes the notation. Mojo writes `1e-07` and `100.0` (P4). |
| `trim`, `upper`, `lower` | the methods of `String` | Part 18 of the specification, section 1: Unicode 17.0 and White_Space. Mojo gives `ασ` for `ΑΣ` and leaves U+00A0 (P4). |
| division, conversion of floats, `%` of floats | `//`, `Int32(x)`, `%` | VALUES.md fixes them. Mojo rounds down and gives arbitrary numbers for NaN (P4). |
| `OrderedMap` | `Dict` | Part 18, section 3: gaps are closed. |
| unions with a tag | `Variant`, `union` | `Variant` has no test for several arms, and its tag changes when a union gets wider. An arm that cannot be copied cannot be moved out of a `union` (P9), whose layout Mojo calls unstable. |
| `Box` | `OwnedPointer` | `Optional` of it takes 16 bytes and not 8 (P9) |
| `Shared`, `Weak` | `ArcPointer` | It cannot release a value whose release can fail, and always counts atomically: 3.3 ns for each step up and down (P10). |
| function and interface values | closures and traits of Mojo | A closure has a type of its own, so two cannot be stored in one field. A trait has no value that hides its type. |
| tasks, sequences, the loop | coroutines of Mojo | Their types are private since 1.1.0, and `__async` and `__await` are marked unstable since 1.2.0. Part 9 of the specification, section 6, needs a loop for each thread. |
| engine for patterns | none exists | Part 19 of the specification fixes what matches. The library of Mojo has no engine. |

## 4. What the platform does not give

These differences are not reported by Mojo. Each has one owner here and tests of its own.

| Difference | What we do | Owner |
| --- | --- | --- |
| **Operands are read late.** In `a + bump(a)` the variable `a` is read after the call (P3). | An operand is written at its use only if `lateNesting` says that nothing changes it before. Otherwise it gets a name first. | `emit/source`, `emit/operand` |
| **`a * b + c` is rounded once** by default (P5). VALUES.md says that each operation rounds. | `--fp-mode contract=off`, and the output does not compile without our options | `project/options`, `project/start` |
| **Memory can be freed while a loan is alive**, if its origin is untracked (P2). | Loans have the wildcard origin, which keeps every value alive while the loan is used. Untracked origins are allowed only inside the runtime and in closures for a library. | `layout/loan` |
| **Loans with a wildcard are not checked**: neither overlap nor a move of the owner (P18). | rules G1 to G7 before printing | `emit/grant` |
| **Small types are passed by value**, also where a pointer to the input is returned (P18). | A loan of a number is its value, and one of a union is a value too. An input of a type of a library is declared with `ref`. | `layout/loan` |
| **`store` of an `Atomic` asks for access for change**, which the language does not (P29). | one function of the runtime, only for `Atomic` and `Mutex` | `runtime/place` |
| **A closure does not keep alive what is behind a wildcard**, and a library function then reads destroyed memory (P25). Mojo warns. | the function value is used once more after the call | `emit/library` |
| **Division rounds down**, `%` follows it, and a float that does not fit gives an arbitrary integer (P4). | functions in the runtime, checks in place | `emit/number` |
| **Checks of containers go away** with the option `ASSERT=none` of the user (P20). | the checks of the language are our own | `emit/compute` |
| **Two versions of a package**: the first one is taken without a message (P16). | the program is refused | `selection/links` |
| **There are no variables outside of functions.** | the loop is a hidden input, and constants are `comptime` or kept by the loop | `emit/call`, `emit/constant` |

## 5. Limits and refusals

What the backend cannot translate ends with a code, a message and the place in the source. An internal error is a defect of the compiler and never the answer to a correct program.

| Code | When | Owner |
| --- | --- | --- |
| MOJO_LINK | an external operation has no link or two, its package has changed, a native file does not have the declared function, two versions of a package are needed, or a type lacks a trait that a parameter of a library needs | `selection/links` |
| MOJO_EXPORT | the selected functions are none, or two have one name in one module | `selection/exports` |
| MOJO_LIMIT | a type is larger than Mojo allows. No such limit is known today. | `layout` |
| MOJO_VERSION | the installed Mojo is not the pinned one, or there is none | `command/target` |
| MOJO_UNSUPPORTED | the program uses something that is not written yet. The message names it. | the file that would write it |

**Limits of the platform**

| Limit | Behaviour |
| --- | --- |
| no `goto` and no labels | a body that waits goes back to its place by skipping ([part 5](lld/05-tasks-and-threads.md#2-the-frame)) |
| a field cannot have a wildcard origin | a struct with loans has a parameter for each access ([part 3](lld/03-loans-and-releases.md#2-the-forms-of-a-loan)) |
| expressions can be nested 1000 deep | a part gets a name at depth 100 |
| the native stack ends at some depth | The program ends. Recursion 100,000 deep ran (P14). For releases see section 7. |
| asynchronous functions of Mojo cannot be called | they are left out of descriptions, and native code uses `Pending` |
| a library function does not say whether it is safe | the program acknowledges the call, except for written rules and our list ([part 6](lld/06-libraries.md#6-facts)) |
| four shared libraries of Mojo, together 6.2 MB, are needed to run a program | they come with the package `mojo` |

Only Linux x64 is tested. ARM and macOS were never tried.

## 6. State

The other parts describe the finished backend. This table says what exists. The code works with the shared compiler at `fee1b9a18`: 252 of its cases with calls run, and 412 wait. The specification of this design is newer (tsonic, branch `code-as-data`), and the code has to be moved to it.

| Part of the specification | Built | Not built |
| --- | --- | --- |
| numbers, truth values ([VALUES](https://github.com/tsoniclang/tsonic/blob/main/spec/current/VALUES.md)) | all operations with their checks | |
| functions, branches, loops ([2](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/02-functions.md)) | calls, results, several modules, order of reading | loans in local variables: a loan for change becomes a copy today, see [work.md](../work.md#2-corrections-of-the-code) |
| ownership ([3](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/03-ownership.md)) | loans as inputs | releases, flags, loans in fields, results and captures, the rules G1 to G7 |
| classes ([1](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/01-source-to-signatures.md)) | a struct in the tree and the printer; nothing makes one | everything else |
| unions, absence ([4](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/04-unions.md)) | | everything |
| closures, interfaces ([6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/06-closures.md)) | | everything |
| constants ([7](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/07-evaluation.md)) | numbers, truth values, texts | arrays, classes, records, functions, patterns |
| errors ([8](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/08-failure.md)) | failures of the language, an uncaught error with its place | `throw`, `try`, `catch`, `finally` |
| tasks, threads ([9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md)), sequences ([15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md)) | | everything |
| modules ([13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md)) | output modules, names, links of external functions, exports | links to native folders, the manifest, files for a target through the command |
| descriptions ([14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md)) | | the reader. Owners, views and `protocol` are missing in the shared compiler as well. |
| arrays, lists, slices ([17](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/17-arrays.md)) | | everything |
| text, maps ([18](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/18-text-and-maps.md)) | `+` and templates with texts, whole numbers and truth values; comparison | floats as text, all methods, positions, maps, sets |
| patterns ([19](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/19-regular-expressions.md)) | | everything |
| records, destructuring ([20](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/20-records-and-patterns.md)) | | everything |
| command ([21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md)) | | everything |
| `ast`, `code` ([22](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/22-ast.md), [23](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/23-code.md)) | | functions without a name and a place in a source |

Codes: only MOJO_LINK and MOJO_EXPORT exist. The other refusals are errors without a code and a place.

## 7. Open decisions

**1. Releases of long chains.** A program can build a chain of any length:

    class File { @drop end(this: mut<File>): void { count(); } }
    @reference class Node {
        file: File;
        next: Node | null;
        constructor(next: owned<Node | null>) { this.file = new File(); this.next = move(next); }
    }

The release of a node releases the next one. If each release calls the next, a chain of 1,000,000 nodes ends the native stack, and the program cannot catch that. The specification does not say what holds.

| | The language promises every length | The language does not promise it |
| --- | --- | --- |
| release of a type that contains itself | a loop with a list of pending work: 23 to 26 ns for each node, against 24 ns with calls (P19) | calls; a long chain ends the program |
| what a programmer has to do | nothing | release long chains in a loop of their own |

Recommendation: promise it. The decision holds for every target. Until then nothing is built that excludes one of the two.

**2. `node:` and `js:` outside of JavaScript.** Parts 13, 16 and 21 of the specification plan these libraries for every target:

    import { readFileSync } from "node:fs";

| | Rebuild them for this target | Leave them out here |
| --- | --- | --- |
| a program for several targets | one import | one small file for each target, which uses the library of its platform: `files.mojo.ts` with `std` |
| cost | a second library with the behaviour of Node, kept up for each target | none; parts 13, 16 and 21 change, and our own command gets one file for each target |

Recommendation: leave them out, as "native first" says.
