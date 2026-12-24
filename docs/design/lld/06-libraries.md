# 6. Libraries

How the target reads Mojo packages and describes them to the shared compiler, and how generated code calls them. The rules for descriptions are in [part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md) of the specification.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `libraries/tool` | starting `mojo doc`, reading files, a cache by content | reading the answer |
| `libraries/find` | from a name to a package or a compiled package on the disk | types |
| `libraries/document` | what `mojo doc` gives, as rows. It has a private reader for this one format. | meaning |
| `libraries/signatures` | the text of a type, an origin or a condition as a tree | forms |
| `libraries/homes` | the module and the id of each declaration | |
| `libraries/forms` | the form of a type in Tsonic, for inputs and results | which function is chosen |
| `libraries/describe` | the answer: modules, declarations, facts, omissions | the rules of the checker |
| `libraries/standard` | the functions of Mojo's own library that need nothing, for the pinned version | everything about other packages |
| `libraries/links` | for each id the exact function, its parameters and conversions | |
| `src/emit/library` | the call with its conversions | choosing |

`tool` is the only file outside of the language. It has one native file for Node, which is used while this repository is built, and one for Mojo, which is in the finished command.

## 2. Finding

- A name such as `std.math` or `acme.text` is what Mojo itself writes after `from`. The package is looked for in the folders that the environment of pixi gives to `mojo build`, in their order. No other folder is searched.
- **Identity:** the name, the version from the lock file of pixi, and the content.
- **One version for each name.** With two versions of `acme` in the folders, Mojo takes the first one without a message (P16). So if two Tsonic packages need different versions of a Mojo library, the program is refused with MOJO_LINK by `selection/links`, which compares the package, the version and the content of all links.
- If no package has the name, the answer names the folders that were searched.

## 3. Reading

`mojo doc` gives JSON for a source package and also for a compiled package `.mojoc`, without the source and without running anything (P16). It takes 0.4 s for a small package, and it is started once for each package. The JSON has the version of Mojo, and for each function the inputs with their conventions, parameters with their bounds, `raises`, conditions, the result with its origins, and whether it is deprecated.

What it does not have, and what follows:

| Missing | Consequence |
| --- | --- |
| fields and functions whose name begins with `_` | nobody can see whether a struct is only plain data. So a struct of a library is never `value`. |
| the type of an error (`raises Bad` is shown only as `raises`) | the fact is `fails yes`. The text of the error is read when it arrives. |
| a structure for types | types, origins and conditions are texts such as `Span[UInt8, origin_of(self.data)]`. `signatures` reads them. A text that it cannot read leaves the declaration out with this reason. |
| whether a function is unsafe | [section 6](#6-facts) |

`mojo doc` ended with an internal error for a module that passes on names of a compiled package (P16). The reader does not need this: it reads the package itself.

## 4. Names

- A module of the description is a module of the package: `std.math`.
- The spelling of the library stays. What Tsonic cannot have as a name follows the one rule of part 14, section 7.
- An id is the package, the module, the owner, the name and the signature as Mojo writes it. So two overloads have two ids.
- A type is described once, in the module that defines it. A name that `__init__.mojo` passes on refers to it. The JSON gives the path of each type.

## 5. Forms

| Mojo | Tsonic |
| --- | --- |
| `Int`, `UInt` | `int64`, `uint64`, as an input for reading, an owned input or a result. They are other types than `Int64` and `UInt64`, so the value is converted, which costs nothing. Behind `mut` and inside another type, such as `List[Int]`, there is no conversion, and the function is left out. |
| `Int8` … `UInt64`, `Float32`, `Float64`, `Bool` | the same types |
| `String` | `string`, without a copy |
| `StringSpan` | `string` as an input for reading: a view of our text. As a result the text is copied at once, so nothing is lent. |
| `Optional[T]` | `T \| null`. As an input for reading only if `T` is a number or a truth value, else as `owned<T \| null>`: our loan of such a union has no `Optional` in memory that could be lent. |
| `List[T]`, `Span[T, o]`, `Array[T, N]` | `T[]`, `Slice<T>`, `T[N]`, without a copy |
| input without a word, `mut`, `var`, `deinit self` | read, `mut<T>`, `owned<T>`, `owned<T>` |
| `ref` with open mutability | two overloads |
| `out` | the result |
| `Tuple[A, B]` as a result | the record `{ first: A, second: B }` |
| `ref[a] T` as a result | `borrow<T, a>` or `mut<T, a>`; a copy for a number |
| parameter `T: A & B`, `where conforms_to(T, A)` | `T extends …` if every bound has a form. `Copyable` is `Copyable` of the language ([part 2](02-values.md#10-copies)). `Movable` and `Deinitable` are not written in the declaration. |
| parameter `N: Int` | `N extends comptime<int64>` |
| inferred parameter | not written by the caller |
| default value | an overload without this input |
| `*args` | overloads up to eight, and one with a list if there is one |
| `raises` | can fail |
| `def(Int) thin -> Int` and a parameter `F: def(Int) -> Int` | a function type |
| `@staticmethod`, `__init__`, `__getitem__`, `__add__` | static method, constructor, `get`, the operator |
| trait | interface, if all of its requirements have a form |
| `enum` | a class with constants, or a union of one class for each case if it has data |
| `DType`, `SIMD` with more than one element, a condition without a form, a type that cannot be moved, `async` | left out |

**Conversions.** Apart from `Int`, `UInt` and `StringSpan` both sides have the same types, so an input is lent or moved, and no code of a library runs for it.

**The type for a parameter.** A bound of Mojo can ask for more than the declaration in Tsonic says. For each closed call `selection/links` compares the traits that the parameter needs with those of the type: `Copyable` with `Program.copies`, `Deinitable` with the groups of [part 3](03-loans-and-releases.md#7-releases), because a planned type does not have it. A type that lacks one is MOJO_LINK at the call, in `check` as in `build`.

**Categories.**

| Category | Which structs |
| --- | --- |
| `view` | those with an origin parameter: they contain a loan |
| `owner` | all others |
| `value` | none ([section 3](#3-reading)) |
| `handle` | none by itself. Mojo has no general sign for a handle: a type that can be copied may be plain data or, as `ArcPointer`, a second name for the same object. Only written rules can state it. |

A struct that would need a category that the shared compiler does not take is left out with this reason. It is never described as something else to get around this.

**Functions of the program as inputs.** A library compiles its function for the type of the closure. The call has a small closure of Mojo around our function value ([section 7](#7-links-and-calls)). An origin does not prove that the library made no copy of the function. So `calls` is "during the call" only with a proof: written rules, or a function of Mojo's own library in our list whose documentation says it. Otherwise it has its careful value, and a function with loans in its captures is refused (LINK10).

**Asynchronous functions** of Mojo cannot be described: the type of a coroutine is private. A native file with `Pending` can offer the operation ([section 8](#8-native-files)).

## 6. Facts

| Fact | From |
| --- | --- |
| `fails` | `raises` |
| `writes` | `mut`: `replace` after success, and after an error if the function can fail. Otherwise nothing. |
| `keeps`, `escapes` | the origins in the signature. A loan can go only where its origin stands. In the result it is `result`; in another input the function is left out. |
| `contains` | nothing without an origin parameter; else the loan, for reading or for change |
| `copies` | `no`; `yes` only from written rules. The trait `Copyable` does not say whether the copy is independent. |
| `release` | the destructor: the platform, cannot fail. It is library code without a place in the source, so it needs written rules or a row in our list; without them the struct is left out. A struct that is not `Deinitable` must be finished with one of its functions that take `deinit self`. |
| `requires` | below |
| `thread` | Mojo does not state it. The profile says "program": a library is called on the thread of the caller, and only a native file with its own rules can say `any`. |
| `sendable`, `shareable` | no |
| `accepts` | `no` if the parameter is not `raises`. Else `native`: that a function of the program may fail does not say that the library passes the failure on. `passes` comes only from written rules. |
| `ends`, `reenters` | not stated, so they have their careful values |
| `values` | none: Mojo has no types for single values |

**A task has no fact of its own** ([part 14 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-libraries-and-target-files.md)). The function of a native file for a `Task<string>` gives a `Pending[String]`, and the types say everything about it.

**Guarantee.** "A loan goes only where its origin stands" is the guarantee of Mojo for code without unsafe parts. Mojo does not mark unsafe code in a signature unless its name says so. A library that breaks its own signature is outside of what can be proved, as with every description. The sources of a result include inputs that are passed by value and contain a loan, such as a `Span`. The guarantee is about where a loan goes. It says nothing about `requires`, about threads, or about whether two inputs may overlap.

**Who states that a call needs nothing.** There are two sources, and no setting in `tsonic.json` that trusts a package.

1. **Written rules**: `rules.json` of a package, or of a native file for its own functions.
2. **The list of this target for Mojo's own library**, `libraries/standard`. It says what is allowed. It holds only for the pinned version, and with another version of Mojo it states nothing. A function gets a row if both are true:
   - The documentation says that the call is checked, or that it has a result for every input. The row has the full signature, this sentence and its page.
   - A test calls it at its limits, with `-O0`, with `-O3`, and with `-O3 -D ASSERT=none`. All three give the documented result.

The third build is needed because `ASSERT=none` belongs to the user of the output, and it removes checks (P20):

| Call | `-O3` | `-O3 -D ASSERT=none` |
| --- | --- | --- |
| `list[5]`, `list[-1]`, `span[5]`, `array[5]` of three elements, `text[byte=9]` | ends the program | reads other memory |
| `list[1:9]`, `pop` of an empty list | ends the program | goes on without a message; the part has the length 8 |
| `value()` of an empty `Optional` | ends the program | ends the program |
| `atof("no")` | raises an error | raises an error |
| smallest `Int` `//` -1, `1 << 64`, `factorial(25)` | an arbitrary number | an arbitrary number |

So subscripts of containers are not in the list. Neither are functions whose documentation says nothing about their limits, which is the usual case: of the 2,444 functions in the documentation of the library, counting each overload, 329 mention a check or a condition at all (P20). `sqrt` gave `nan` for -1 in every build, but its documentation does not say so, and it needs an acknowledgement or a native file with rules. Lists, texts and numbers of a Tsonic program are not concerned. They use the runtime and the checks of the language, not descriptions.

**Every other call is acknowledged** by the program. The text of the condition is made from the row of `mojo doc`:

    acme.text.pad(text: String, width: Int) raises -> String, acme 1.4.2:
    Mojo does not state whether this call is safe. Its documentation says: "width must not be negative."
    By unsafe you state for these inputs: the call uses only memory that it may use; after it has returned,
    the library keeps nothing of text; the result, and an error that it raises, can be used and released
    at any later time.

- The first line has the exact overload, the package and the version from the lock file.
- The sentence of the documentation is there if the function has a part about safety or limits. It is quoted and not interpreted.
- The rest follows from the signature: what is kept is named for each input, and the result and the error only if there is one.
- It replaces only the missing evidence about memory. Where a loan goes, whether inputs overlap, threads and releases need their own statement. If one is missing, the function is left out. A function with such a condition is no function value.

**Steps without a place in the source.** Nobody can acknowledge what the program does not write. If such a step of a library needs a condition, it is left out, or a native file with rules offers it:

| Step | Without written rules or a row in our list |
| --- | --- |
| release of a struct of a library | The struct is left out, with the functions that need it. Types with a form of the language, such as `String` and `List`, are not concerned. |
| a step of an iterator of a library | left out |
| text of an error of its own type | belongs to the acknowledged call, and its text says so. The handler writes the text of the error at once and gives the error up, so nothing of it is left later. |
| conversion of an input or a result | none calls code of a library |

## 7. Links and calls

A link has the package, the module, the owner, the name, the parameters that have to be written, the native type of each input, and one conversion for each input and the result. The command gives the links of the reader to the backend, and `selection/links` requires exactly one for each external operation that is reached, with the package and content that were described. Everything else is MOJO_LINK.

**Only one overload may fit.** Mojo chooses again in our output. The backend gives a function to a variable of the exact type, and Mojo then takes the overload with that signature:

    var show: def(Int64) thin -> String = pick

This chose correctly between four overloads, also where one of them is generic (P16). It costs nothing after optimization. For a method and for a function with parameters, the parameters are written, `each[T=String, N=3]`, and the inputs get their exact type. If two overloads of the library would still fit equally, `libraries/links` finds this from the full list of overloads, and the function is left out.

**Access.** A link states for each input whether it is for reading or for change. Only `weaken` may stand between the program and the library, never the other direction (rule G2). The result of a function that lends a number is read at once ([part 3](03-loans-and-releases.md#3-which-form-a-loan-gets)).

**A function as an input** is a closure of Mojo that calls our function value:

    var called = value.bare()
    def step(n: Int) {var called, mut loop}:
        called.call(loop, Int64(n))
    each(items, step)
    keep(value)

- Mojo 1.3.0 warns if a closure captures a value whose type has a wildcard, because it does not keep the value behind it alive. A closure without the last line read a text that was already destroyed, and the address checker said nothing (P25).
- So the closure captures a copy of the two pointers of the function value with an untracked origin, and `keep(value)` after the call uses the function value once more. The environment and everything that it refers to then live until the call has ended. This ran with the address checker, without a warning (P25).
- If the function may be kept by the library, it owns its environment. Then the environment is a block that the closure owns, with a destructor that releases it, and the closure has a pointer to the loop, which ends after everything else on its thread.

**Errors** are in [part 4](04-functions.md#11-errors).

## 8. Native files

`render.mojo` beside `render.ts` implements its external declarations.

- The command runs `mojo doc` once for the native files of a package in `describe`, together with that of the packages. The backend compares each declaration with the function: name, conventions, types, `raises`. A difference, a missing file or a missing function is MOJO_LINK at the declaration.
- The rules of the author are in `render.rules.json`, as part 14 of the specification says.
- The file uses ordinary types of Mojo, those of [section 5](#5-forms). For a result that comes later, a wait and a state between two calls it imports `tsonic_runtime.loop` and `tsonic_runtime.task` ([part 5](05-tasks-and-threads.md#9-results-from-other-threads)). It imports nothing else of the runtime, except `Failure` for a `Handler`.
- **Inputs beside the declaration.** The function has the inputs of its declaration in their order. Before them it can have `mut loop: Loop`, then one state. A caller in Tsonic does not see them.
- **One folder for each package.** The build has a package of Mojo for the native files of each Tsonic package, `tsonic_native/<package>`. In it every `.mojo` file of the source folder is a link, also a helper without a `.ts` beside it. Its name is the path from the source folder with `_` in place of `/`: `fs/promises.mojo` is `fs_promises.mojo`. `mojo build` compiles the files in place through these links. **Reason:** Mojo cannot import `fs.mojo` and `fs/promises.mojo` side by side, because one name would be a module and a package.
- **A native file imports its neighbours** by these names with a point, `from .fs_promises import …`, `from .syserror import fail`.
- If two files of a package get one name, as `fs/promises.mojo` and `fs_promises.mojo` do, MOJO_LINK names both paths.

**Files for a target.** `name.mojo.ts` is the form of the module `name` for this target, and it can import every Mojo package, also `std`. The shared command chooses it, and nothing of the choice reaches the reader or the backend.

## 9. Loops over a library

A struct of Mojo with `__iter__` gives an iterator with `__next__`, which raises `StopIteration` at the end. Its description is a member with the result `Sequence<T>`, and its link has the type of the iterator and the way to its step. The iterator lies in the frame of the loop, and a step is a call without a block.

A step and the release of the iterator have no place in the source where somebody could acknowledge them. So a loop is described only if both need nothing ([section 6](#6-facts)). Otherwise the member is left out, and a program uses a function of the package or a native file.

## 10. Unknown

Mojo has no type for "any object". So no type of a library becomes an `Unknown` by itself, and only `Unknown.from(x)` makes one. It is a struct of the runtime with a tag, a text, a number of 64 bits and the kind of the number. A handle in it is a pointer with a function that counts. The questions of [part 15, section 6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md#6-unknown-values) are functions of the runtime.

## 11. Functions of the interface

The functions are those of the [guide](https://github.com/tsoniclang/tsonic/blob/main/docs/guide/frontend.md) of the shared compiler. `command/describe` calls them with the rows of `libraries/describe`.

| Function | By the reader |
| --- | --- |
| `wantedModules` | comes from the shared command, which gives all names at once |
| `describeModule` | one for each module of a package that something is used from |
| `declareItem`, `declareType`, `declareMember` | the text in Tsonic, with the id of [section 4](#4-names) |
| `referTo`, `passOn` | a type of another module; a name that `__init__.mojo` passes on |
| `stateRequires`, `stateThread` | always, because both have to be stated |
| `stateContains` | for every struct |
| `stateFact` | `fails`, `keeps`, `escapes`, `accepts`, `category` |
| `stateWrites` | for a `mut` input |
| `stateCalls` | for an input that is a function |
| `omitItem`, then `omittedInput` or `omittedKind` | every overload without a form: its owner, name, number of inputs and reason. For each input its type if it has one in Tsonic, else one of the kinds that is certain. |
| `nameItems`, `nameItem` | the external declarations of a native file |

**Example.** `import { each } from "shapes"` with the function

    def each[T: Copyable, //, N: Int](items: List[T], mut count: Int64, var last: T) where conforms_to(T, Deinitable)

gives

    export declare function each<T extends Copyable, N extends comptime<int64>>(
        items: T[], count: mut<int64>, last: owned<T>): void;
    facts  fails no; thread program; count writes replace; items, count escape no; last keeps yes;
           requires a text, because nobody has stated that the call needs nothing

and the call `each<string, 3>(names, n, "c")`, inside of `unsafe`, becomes `each[T=String, N=3](names, n, String("c"))`. `each<Point, 3>` is accepted for a class `Point` that implements `Copyable`, and refused with MOJO_LINK if `Point` has a hook, because Mojo cannot release it by itself. With `mut count: Int` the function would be left out.

## 12. Tests

| Proof | Group |
| --- | --- |
| the description of small packages with every row of section 5, and calls of them | libraries |
| each row of `standard` at its limits in three builds | libraries |
| two versions of a package, a package without the function, another content than described | libraries |
| a function of the program as an input: called during the call, kept, with a text as a capture, with a failure | libraries, with the address checker |
| a native file with a wrong convention, type or `raises`, and one that gives its result later | programs |
| a parameter with `Copyable` and `Deinitable`, called with a number, a text, a class with a copy, one without, and one with a hook | libraries |
| `Int` as an input, a result, behind `mut` and in a list; a `StringSpan` as a result; `Optional` as an input | libraries |
| the shared compiler accepts every declaration that the reader makes for the package `std` | libraries |
