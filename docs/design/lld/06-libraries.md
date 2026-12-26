# 6. Libraries

How the target reads Mojo packages and describes them to the shared compiler, and how generated code calls them. The rules for descriptions are in [part 14](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md) of the specification.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `libraries/tool` | starting `mojo doc`, the content of files | reading the answer |
| `libraries/json` | the form in which `mojo doc` answers and pixi writes its records | what the fields mean |
| `libraries/find` | from a name to a package or a compiled package on the disk | types |
| `libraries/document` | what `mojo doc` gives, as rows | meaning |
| `libraries/signatures` | the text of a type as a tree | forms |
| `libraries/homes` | the names and the ids of the declarations | |
| `libraries/native` | the functions and structs of the native files of a package against their declarations | which of them are used |
| `libraries/forms` | the form of a type in Tsonic, for inputs and results | which function is chosen |
| `libraries/overloads` | what one overload of Mojo is in Tsonic, for each number of inputs and each type of numbers, or why nothing | names, modules |
| `libraries/describe` | the answer: modules, declarations, facts, omissions | the rules of the checker |
| `libraries/standard` | the functions of Mojo's own library that need nothing, for the pinned version | everything about other packages |
| `libraries/links` | for each id the function, the conversions and what the call needs | |
| `src/emit/adapters/library` | the call with its conversions | choosing |

`tool` is the only file outside of the language. It has one native file for Node, which is used while this repository is built, and one for Mojo, which is in the finished command.

## 2. Finding

- A name such as `std.math` or `acme.text` is what Mojo itself writes after `from`. The package is looked for in the folders that the environment of pixi gives to `mojo build`, in their order. No other folder is searched.
- **Identity:** the name, the version from the record that pixi wrote when it installed the package (`conda-meta`), and the content.
- **One version for each name.** An environment of pixi has one version of each package, and every package of a build uses the environment of the application.
- If no package has the name, the answer names the folders that were searched.

## 3. Reading

`libraries/document` reads the answer for an imported package and for the native files of a package. If Mojo cannot locate `std`, report that once with the instruction to run the command through `pixi run`. Keep the tool's explanation for other errors. The reader never changes the application's search path.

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

## 5. Forms

**Functions of modules are described.** A struct of a library, and everything that needs one, is left out: its release would be code of the library that has no place in the source and for which nobody states anything. A program that needs such a type declares a class and implements it in a native file ([section 8](#8-native-files)).

| Mojo | Tsonic |
| --- | --- |
| `Int`, `UInt` | `int64`, `uint64`, as an input for reading, an owned input or a result. They are other types than `Int64` and `UInt64`, so the value is converted, which costs nothing. Behind `mut` and inside another type, such as `List[Int]`, there is no conversion, and the function is left out. |
| `Int8` … `UInt64`, `Float32`, `Float64`, `Bool` | the same types |
| `SIMD[dtype, width]` with both as inferred parameters | an overload for each type of numbers that the condition allows: `is_floating_point()`, `is_integral()`, or none. The value has one element, and that is `Float64` itself. So `std.math.exp` is `exp(x: float32): float32` and `exp(x: float64): float64`. |
| `String` | `string`, without a copy |
| `StringSpan` | `string` as an input for reading: a view of our text. As a result the text is copied at once, so nothing is lent. |
| `Failure` from `tsonic_runtime.fault` in a native file | `Error`. A read input takes `failure: Failure`, an owner takes `var failure: Failure`, and a result gives `Failure`. Keep the text, source place and whether a listener was offered the failure. A nullable owner or result uses `Optional[Failure]`. A nullable read uses `Optional[Pointer[Failure, ImmUnsafeAnyOrigin]]`, the loan of part 3. No conversion or implicit copy. |
| `Optional[T]` | `T \| null`. As an input for reading only if `T` is a number or a truth value. For other arms use `owned<T \| null>`: the optional itself may have no address. A native file can take the read loan directly as `Optional[Pointer[T, ImmUnsafeAnyOrigin]]` when the arm is lent by address. |
| `List[T]`, `Array[T, N]` | `T[]`, `T[N]`, without a copy |
| `Span[T, o]` or `ImmSpan[T, o]` for reading, with `o` inferred by `_`, an inferred parameter of type `ImmOrigin`, or `ImmUnsafeAnyOrigin` | `Slice<T>`. A fixed static origin outlives an ordinary loan. A mutable origin would allow writes through a read input. Neither has this form. |
| input without a word, `mut`, `var` | read, `mut<T>`, `owned<T>` |
| default value | an overload without this input |
| `raises` | can fail |
| everything else: other parameters, a loan or a tuple as a result, a function as an input, `*args`, `async`, a condition that is not in this table | left out, with this reason |

**Why not more.** Of the 435 functions in the modules of Mojo's own library, 71 have only plain types, and the numeric functions of `std.math` have the form of the third row. What is left are functions for code that is generic in Mojo: over types, SIMD widths, pointers and iterators. A form for them would have to follow the rules of Mojo for traits and origins, and a native file of a few lines can call each of them.

**What a call can mean.** If an input of a function has a type without a form, no value of a program fits it. Its omission says so, and a call that fits another overload is not in doubt: `exp` for complex numbers does not touch `exp(x: float64)`. Every other omission stands in the way of each call of the name.

**Conversions.** Apart from `Int`, `UInt` and `StringSpan` both sides have the same types, so an input is lent or moved, and no code of a library runs for it.

**Asynchronous functions** of Mojo cannot be described: the type of a coroutine is private. A native file with `Pending` can offer the operation ([section 8](#8-native-files)).

## 6. Facts

| Fact | From |
| --- | --- |
| `fails` | `raises` |
| `writes` | `mut`: `replace` after success, and after an error if the function can fail. Otherwise nothing. |
| `keeps`, `escapes` | the origins in the signature. A loan can go only where its origin stands. The types of section 5 have an origin only in an input, so nothing is kept and nothing escapes. |
| `requires` | below |
| `thread` | Mojo does not state it. The profile says "program": a library is called on the thread of the caller, and only a native file with its own rules can say `any`. |
| `ends`, `reenters` | not stated, so they have their careful values |

**A task has no fact of its own** ([part 14 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/14-descriptions.md)). The function of a native file for a `Task<string>` gives a `Pending[String]`, and the types say everything about it.

**Guarantee.** "A loan goes only where its origin stands" is the guarantee of Mojo for code without unsafe parts. Mojo does not mark unsafe code in a signature unless its name says so. A library that breaks its own signature is outside of what can be proved, as with every description. The guarantee is about where a loan goes. It says nothing about `requires`, about threads, or about whether two inputs may overlap.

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

    acme.text.pad(text: String, width: Int) -> String, 1.4.2: Mojo does not state whether this call is safe.
    Its documentation says: "Pads a text. The width must not be negative." By unsafe you state for these inputs
    that the call uses only memory that it may use, that the library keeps no input after it has returned,
    and that its result can be released at any later time.

- The first line has the exact overload, and the version.
- The documentation is quoted and not interpreted.
- The rest follows from the signature.
- It replaces only the missing evidence about memory. Where a loan goes, whether inputs overlap and threads need their own statement. A function with such a condition is no function value.

## 7. Links and calls

A link has the module, the name, one conversion for each input and the result, and what the call needs: whether the function raises, whether it has the loop as its first input, and which state comes behind it ([section 8](#8-native-files)). The command gives the links of the reader and of the native files to the backend, and `selection/links` requires exactly one for each external function that is reached. Everything else is MOJO_LINK.

**Only one overload may fit.** Mojo chooses again in our output. Every input has the exact type of the overload, as `Int(x)` for an `Int`, so Mojo takes the overload with that signature (P16). If two overloads get the same form, such as those for `Int` and `Int64`, the one without a conversion is described.

**Where a name is.** A program writes `std.math`, and the function is in `std.math.math`. `mojo doc` does not say which names a package passes on. So a name is looked for in the module itself, then in the modules directly inside. If several of these have it, it is left out. The output imports it from the module that defines it.

**Errors.** Evaluate the arguments of a raising native call before entering its handler. A failure of an argument belongs to the program and keeps its own place. The one handler calls the overloaded `fromnative` in the runtime. Mojo resolves it from the caught type. A native file forwarding a callback error declares `raises Failure` and passes it on directly. This preserves its place and keeps an error that a listener has already seen from being offered twice. Every other error becomes a `Failure` at the call, with its written text or its type name ([part 4](04-functions.md#11-errors)). The generated call has this form.

    var value: Int64
    try:
        value = Int64(atol(text))
    except error:
        raise fromnative(error^, "main.ts:3:9")

## 8. Native files

`render.mojo` beside `render.ts` implements its external declarations.

- **The native files of a package are a package of Mojo**, as Mojo itself wants it: the folder has an `__init__.mojo`, and so has each folder in it with native files. The output has a link to the folder, `tsonic_native/<package>`, and imports `tsonic_native.app.views.render`. So the files are compiled in place, they import each other as in every package, `from .syserror import fail`, and the editor and `mojo doc` understand them without the output.
- When passing an address to foreign code, keep the pointer typed for as long as possible. Converting it to an integer loses its origin. If the call needs an integer address, including inside an argument array, keep its owner alive through the call with an explicit use after it. A foreign call that retains an address needs a corresponding owner for the entire retention period.
- The native file of `fs.ts` is `fs.mojo`. If the folder `fs` has native files too, it is `fs/__init__.mojo`, because one name cannot be a module and a package in Mojo.
- The command runs `mojo doc` once for the native files of each package that has external functions which the program uses, and compares each declaration with the function: name, number of inputs, conventions, types, `raises`. A difference, a missing `__init__.mojo`, a missing file or a missing function is MOJO_LINK at the declaration. A name with overloads in Tsonic has overloads in Mojo, and the types find the right one. A type parameter of the native function stands for any type, but for the same one in all inputs. So `def last[T: Movable & Deinitable, //](values: List[T]) -> ref[values[0]] T` implements `last<T>(values: T[]): borrow<T>`.
- **Bounds of a function.** Link the implementation once per declaration. Matching its native signature at each closed use. Where a native type parameter first occurs, record the input and the path through its type arguments. For example, `List[T]` binds `T` at element zero of that type, regardless of the order of the parameters in the two declarations. A callback parameter follows the callback rule below. Before emission check the documented bounds against the chosen representation with the same trait table as for classes. A loan uses the type of its place. A value with a planned release can pass through a `Movable` parameter, but a destructor cannot perform its plan. Reject a missing trait with MOJO_LINK at the use, naming the argument and trait. A path must name an existing parameter at every step. An optional has just one payload at position zero. A scalar has no parameters.
- **One implementation.** Compare all overloads of the name, accounting for the optional loop and state after the receiver. Two matches give MOJO_LINK in either order, even when one raises and the other does not. For a single match, `raises` is allowed only if the declaration can fail.
- The rules of the author are in `render.rules.json`, as part 14 of the specification says.
- The file uses ordinary types of Mojo, those of [section 5](#5-forms), and structs of its own. For a result that comes later, a wait and a state between two calls it imports `tsonic_runtime.loop` and `tsonic_runtime.task` ([part 5](05-tasks-and-threads.md#9-results-from-other-threads)). A `Handler` can use `Failure`. A library that delivers program events uses the [two hooks](05-tasks-and-threads.md#11-an-entry-that-waits) in `tsonic_runtime.events` and the owning `Called` in `tsonic_runtime.callback`. A file handle can use `Lock` from `tsonic_runtime.inbox` to guard the waiters for concurrent `close` calls, because dropping the first closer must leave the others able to receive the result.
- **Inputs beside the declaration.** The function has the inputs of its declaration in their order. Before them it can have `mut loop: Loop`, then one state. A caller in Tsonic does not see them. Only the inputs that are more than those of the declaration are taken for them: a declared input can be `Defaultable` too.
- A native input for `mut<Slice<T>>` takes a span in a binding for reading. Only its elements can change, as [part 17](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/17-arrays.md) requires. Write `MutSpan[T, _]`, `MutSpan[T, MutUnsafeAnyOrigin]` or `Span[T, MutUnsafeAnyOrigin]`. Mojo 1.3.0 documents the first as `MutSpan[T]`. The mutable alias fixes the element access even when the origin is inferred. A named inferred parameter of type `MutOrigin` supplies the same mutable access. For reading use the origins of section 5. Mojo documents an inferred `_` without the origin argument. Plain `Span[T, _]` is for reading only. Reject a mutable binding or an immutable element origin for a mutable slice, and reject a mutable element origin for a read-only slice.
- **C functions.** Mojo takes one declaration of a C function for a whole program and refuses a second one with other types. So a native file that uses `external_call` passes the same types as Mojo's own library does: a pointer where the function has a pointer, and `Int` for the results of `opendir`, `readdir`, `realpath` and `getcwd`.
- **A declared class** is a struct of the native file with the same name. Its constructor is `__init__`, and its methods are methods of the struct. Its type parameters correspond by position to the parameters of the declaration. The compiler writes the selected arguments on both the type and the constructor. It checks the bounds in `mojo doc` at the use, using the documented traits of a native struct when that struct is an argument, with MOJO_LINK naming the argument and the trait when they do not agree. A type with a release that the program must perform cannot be such an argument. A native handle, a text, a list of numbers or a class of these fields can be an argument when the Mojo destructor does the whole job. This holds through containers. `Box<Key[]>` is possible with a native handle `Key`. A hook such as `@drop` on `Held` rules out both `Box<Held>` and `Box<Held[]>`. A function with an owned capture and a task also need the release plan of the program. Keep its ownership in Tsonic, because a native destructor has no loop or release plan. A method may have its own parameters in addition to those of the struct. A value is released by the destructor of the struct at the moment of the plan ([part 3](03-loans-and-releases.md#7-releases)).

**Identity of handles.** A native struct for a handle with the `identity` fact conforms to Mojo `Identifiable`. The command checks that trait in the documentation of the struct and reports MOJO_LINK at the class when it is missing. The output compares the handle values with `is` or `is not`. Ordinary loans still compare addresses.

**Program types.** Use a target source, for example `boundary.mojo.ts`, when a native file cannot name a type in the declaration. A function result, a list of functions as an input, or a result whose record belongs to the program gives MOJO_LINK at that declaration. In the target source return the function, traverse the list or construct the record in Tsonic. Declare as native only the operations that use types the native file can name. A generic operation may pass its type argument through without naming a concrete program type.

**Native callbacks.** The runtime declares `Callback(Movable)` with `end(deinit self, mut loop: Loop) raises Failure`. The native package declares a trait that refines it. For example, `trait Tick(Callback)` declares `invoke(self, mut loop: Loop) raises Failure` for a function without arguments or result. The native function takes `[F: Tick, //]` and a parameter `f: F` for reading or `var f: F` for ownership. Only the latter can end it. The caller constructs the wrapper at this argument. A borrowed function, including one invoked with mutable access to captured state, lends the wrapper for reading. Match the bound in the document of the function to the trait and carry it on the link for that input. Mojo checks the signature against the methods in [part 4](04-functions.md#6-function-values). There is no catalog of signatures.

A callback may install a callback of the same type, including from a release. Pass the program's loop to both methods. The generated wrapper calls through the typed table of [part 4](04-functions.md#6-function-values) so that registration never requires its own address while Mojo instantiates it. The trait and the native handler have no dependency on the generated table.

The author can name numbers, texts and native types. A signature requiring a type of the program, or an asynchronous result, gives MOJO_LINK at the declaration. Keep the callback with such values in Tsonic and pass a function such as `() => f(value)` across the boundary. Never hold a loan of loop state across `invoke`. The callback may enter the same library. An owned callback kept for later runs belongs to a [handler of the loop](05-tasks-and-threads.md) generic in its type. On cancellation or completion the handler ends it. A failure follows the handler's ordinary failure path.

**Files for a target.** `name.mojo.ts` is the form of the module `name` for this target, and it can import every Mojo package, also `std`. The shared command chooses it, and nothing of the choice reaches the reader or the backend.

## 9. Left out: loops over a library

A step of an iterator of a library and its release have no place in the source where somebody could acknowledge them. So no iterator is described. A program uses a function that gives a list, or a native file.

## 10. Unknown

Mojo has no type for "any object". So no type of a library becomes an `Unknown` by itself, and only `Unknown.from(x)` makes one. It is a struct of the runtime with a tag, a text, a number of 64 bits and the kind of the number. A handle in it is an `ArcPointer` of a `Block`, which has the function that ends the value. The handle is moved in, and each copy of the `Unknown` counts. The questions of [part 15, section 6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md#6-unknown-values) are functions of the runtime.

## 11. Functions of the interface

**Backend.** The [package declarations](../../../compiler/target.d.ts) give the exact types of the functions in [src/index.ts](../../../src/index.ts). Use one checked `Program` and a fresh `createOptions()` for an emission.

1. For an application leave the selection empty. For a library call `selectEntry(options, position)` for each selected position in `programEntries(program)`.
2. Read `externals(program)` and `externalClasses(program)` for the ids and signatures. Use `linkClass(options, id, module, name)` to associate a class with its struct. Supply its declared traits with `linkTrait(options, id, trait)` and its parameter bounds with `linkBound(options, id, position, trait)`.
3. For each function call `linkFunction(options, id, module, owner, name)`. The module is a dotted name and the owner is a struct name or the empty text. On the same options, `linkValue` appends the next conversion for this function, one per input in order and then the result. Use `""` for identity or `Int`, `UInt`, `StringSpan` as in section 5. `linkNeeds(options, raises, looped, state)` records whether this function raises, takes the loop, and needs the named state struct (empty for none). `linkCallback(options, input, module, trait)` identifies the native trait of a function input by its zero-based position. A repeated callback position or an invalid parameter path gives MOJO_LINK at the use during emission. Finish these calls before starting the next function. For each closed signature, `linkParameter(options, site, input, path, trait)` supplies a bound. The site is the position in `externals(program)`. Both input and type argument positions in the path are zero-based. The position after the inputs denotes the result.
4. `emitMojo(program, options)` returns a project with the generated files and a manifest, or a diagnostic with code `MOJO_EXPORT` or `MOJO_LINK`. The other field is null. The caller copies the complete runtime package beside the generated files as described in part 1, section 7. A diagnostic has a message and a nullable site with `instance`, `source` and `start`. The command resolves that offset for display.

**Reader.** The functions are those of the [guide](https://github.com/tsoniclang/tsonic/blob/main/docs/guide/frontend.md) of the shared compiler. `command/describe` calls them with the rows of `libraries/describe`.

| Function | By the reader |
| --- | --- |
| `wantedModules` | comes from the shared command, which gives all names at once |
| `describeModule` | one for each module of a package that something is used from |
| `declareItem` | the text in Tsonic, with the id of [section 4](#4-names) |
| `stateRequires`, `stateThread` | always, because both have to be stated |
| `stateFact` | `fails`, `keeps`, `escapes` |
| `stateWrites` | for a `mut` input |
| `omitItem`, then `omittedInput` or `omittedKind` | every overload without a form: its owner, name, number of inputs and reason. For each input its type if it has one in Tsonic, else one of the kinds that is certain. |
| `nameItems`, `nameItem` | the external declarations of a native file |

**Example.** `import { atol, exp } from "app.numbers"` with the functions

    def atol(str_slice: StringSpan, base: Int = 10) raises -> Int
    def exp[dtype: DType, width: SIMDLength, //](x: SIMD[dtype, width]) -> SIMD[dtype, width] where dtype.is_floating_point()

gives

    export declare function atol(str_slice: string, base: int64): int64;      // Int64(atol(str_slice, Int(base)))
    export declare function atol(str_slice: string): int64;                   // Int64(atol(str_slice))
    export declare function exp(x: float32): float32;
    export declare function exp(x: float64): float64;
    facts  fails yes for `atol` and no for `exp`; thread program; requires a text, because nobody has stated that the call needs nothing

## 12. Tests

| Proof | Group |
| --- | --- |
| the description of a small package with every row of section 5, and calls of them | libraries |
| each row of `standard` at its limits in three builds | libraries |
| the shared compiler accepts every declaration that the reader makes for the package `std` | libraries |
| two implementations in either order with optional loop or state, a native file with a wrong convention, type or `raises`, one that is missing, and a folder without `__init__.mojo` | command |
| native files: a failure, a result that comes later, a state between two calls, a class with a constructor and methods, `fs.ts` beside `fs/promises.ts` | command |
| an installed package of Tsonic with its own native files | command |
