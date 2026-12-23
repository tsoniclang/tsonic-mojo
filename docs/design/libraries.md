# Libraries of Mojo and native files

How the target answers `find` and `describe` of the shared compiler (part 14), and how `emit/library` calls what was described.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| libraries/tool | starting `mojo doc`, its version, a cache by content | reading the answer |
| libraries/find | from a name to a package or a compiled package on the disk | types |
| libraries/document | the JSON of `mojo doc` as rows | meaning |
| libraries/signature | the text of a type, an origin, a condition as a tree | forms |
| libraries/forms | the form of a type in Tsonic, for inputs and results | which function is chosen |
| libraries/describe | the answer: modules, declarations, facts, omissions | the rules of the checker |
| libraries/standard | the functions of Mojo's own library that need nothing, for the pinned version | everything about other packages |
| libraries/links | for each id the exact function, its parameters and conversions | |
| src/emit/library | the call with its conversions | choosing |

## 2. Reading

`mojo doc` gives JSON for a source package and also for a compiled package `.mojoc`, without the source and without running anything (P16). It takes 0.4 s for a small package. The JSON has the version of Mojo, and for each function the inputs with their conventions, parameters with their bounds, `raises`, conditions, the result with its origins, and whether it is deprecated.

What it does not have, and what follows:

| Missing | Consequence |
| --- | --- |
| fields and functions whose name begins with `_` | nobody can see whether a struct is only plain data. So a struct of a library is never `value`. |
| the type of an error (`raises Bad` is shown only as `raises`) | the fact is `fails yes`. The text of the error is read when it arrives. |
| a structure for types | types, origins and conditions are texts such as `Span[UInt8, origin_of(self.data)]`. `signature` reads them. A text that it cannot read leaves the declaration out with this reason. |
| whether a function is unsafe | see section 5 |

`mojo doc` ended with an internal error for a module that passes on names of a compiled package (P16). The reader does not need this: it reads the package itself.

## 3. Finding and identity

A name such as `std.math` or `acme.text` is what Mojo itself writes after `from`. The package is looked for in the folders that the environment of pixi gives to `mojo build`. Identity: name, version from the lock file of pixi, content.

**One version for each name.** With two versions of `acme` in the folders, Mojo takes the first one without a message (P16). So if two Tsonic packages need different versions of a Mojo library, the program is refused with MOJO_LINK. Part 14 allows this: a target that cannot load both refuses.

## 4. Forms

| Mojo | Tsonic |
| --- | --- |
| `Int`, `UInt` | `int64`, `uint64` on the platforms that Mojo has |
| `Int8` … `UInt64`, `Float32`, `Float64`, `Bool` | the same types |
| `String`, `StringSpan` | `string`. The text is passed without a copy, because both sides use `String`. |
| `Optional[T]` | `T \| null` |
| `List[T]`, `Span[T, o]`, `Array[T, N]` | `T[]`, `Slice<T>`, `T[N]`, without a copy |
| input without a word, `mut`, `var`, `deinit self` | read, `mut<T>`, `owned<T>`, `owned<T>` |
| `ref` with open mutability | two overloads |
| `out` | the result |
| `ref[a] T` as a result | `borrow<T, a>` or `mut<T, a>`; a copy for a number |
| parameter `T: A & B` | `T extends …` if every bound has a form |
| parameter `N: Int` | `N extends comptime<int64>` |
| inferred parameter | not written by the caller |
| default value | an overload without this input |
| `*args` | overloads up to eight, and one with a list if there is one |
| `raises` | can fail |
| `def(Int) thin -> Int` and a parameter `F: def(Int) -> Int` | a function type |
| `@staticmethod`, `__init__`, `__getitem__`, `__add__` | static method, constructor, `get`, the operator |
| trait | interface, if all of its requirements have a form |
| `DType`, `SIMD` with more than one element, a condition without a form, a type that cannot be moved, `async` | left out |

**Not available yet.** The shared compiler reads the categories `handle` and `value` today. A struct that would be an `owner` or a `view`, and everything that needs a `protocol`, is left out with this reason until part 14 has it. A type whose category cannot be stated is never called a handle to get around this.

**Categories.** A struct that contains a loan is a `view`; this is seen by an origin parameter. Every other struct is an `owner`. Mojo has no general sign for a handle: a type that can be copied may be plain data or, as `ArcPointer`, a second name for the same object. So `copies` is `no`, unless written rules of the package say that its copy is independent (S7). A function that gives a second name for the same object is left out until the limits of a handle can be stated for it.

**Functions of the program as inputs.** A library compiles its function for the type of the closure. The backend writes a small closure of Mojo at the call that calls our function value (P16). An origin does not prove that the library made no copy of the function. So `calls` is "during the call" only with a proof: written rules, or a function of Mojo's own library in our list whose documentation says it. Otherwise it has its careful value, and a function with loans in its captures is refused (LINK10).

## 5. Facts

| Fact | From |
| --- | --- |
| `fails` | `raises` |
| `writes` | `mut`: `replace`. Otherwise nothing. |
| `keeps`, `escapes` | the origins in the signature. A loan can go only where its origin stands. In the result it is `result`; in another input the function is left out. |
| `contains` | nothing without an origin parameter; else the loan, for reading or for change |
| `copies` | `no`; `yes` only from written rules |
| `release` | the destructor: the platform, cannot fail. It is library code without a place in the source, so it needs written rules or a row in our list; without them the struct is left out. A struct that is not `Deinitable` must be finished with one of its functions that take `deinit self`. |
| `requires` | Mojo does not mark unsafe functions. A name with `unsafe_` or a pointer with an unsafe origin shows that there is a condition. A name without it shows nothing. So `nothing` has only the two sources described below. Otherwise the condition is a text that the program has to acknowledge at this call; see below. |
| `thread` | not stated by Mojo. The profile says "program": a library is called on the thread of the caller, and only a native file with its own rules can say `any`. |
| `sendable`, `shareable` | no |
| `accepts` | `no` if the parameter is not `raises`. Else `native`: that a function of the program may fail does not say that the library passes the failure on. It can handle it or raise something else. `passes` comes only from written rules. |
| `protocol` | none. Asynchronous functions are left out, because their type is private in Mojo. |

**Guarantee.** "A loan goes only where its origin stands" is the guarantee of Mojo for code without unsafe parts. Mojo does not mark unsafe code in a signature unless its name says so. A library that breaks its own signature is outside of what can be proved, as with every description. The sources of a result include inputs that are passed by value and contain a loan, such as a `Span`. This guarantee is about where a loan goes. It says nothing about `requires`, about threads, or about whether two inputs may overlap; an overlap needs the proof of rule G4 as in every call.

**Who states that a call needs nothing.** There are two sources, and no setting in `tsonic.json` that trusts a package.

1. **Written rules**: `rules.json` of a package, or of a native file for its own functions.
2. **A list of this target for Mojo's own library**, `libraries/standard.json`. It is a list of what is allowed and not of exceptions. It holds only for the pinned version. With another version of Mojo it states nothing. A function gets a row if both are true:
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

So subscripts of containers are not in the list. Neither are functions whose documentation says nothing about their limits, which is the usual case: of the 2,444 functions in the documentation of the library, counting each overload, 329 mention a check or a condition at all. `sqrt` gave `nan` for -1 in every build, but its documentation does not say so, and it needs an acknowledgement or a native file with rules. Lists, texts and numbers of a Tsonic program are not concerned. They use the runtime and the checks of the language, not descriptions.

**The text of a condition** says what the author vouches for, so that they can check it. It is made from the row of `mojo doc`:

    acme.text.pad(text: String, width: Int) raises -> String, acme 1.4.2:
    Mojo does not state whether this call is safe. Its documentation says: "width must not be negative."
    By unsafe you state for these inputs: the call uses only memory that it may use; after it has returned,
    the library keeps nothing of text; the result, and an error that it raises, can be used and released
    at any later time.

- The first line has the exact overload, the package and the version from the lock file.
- The sentence of the documentation is there if the function has a part about safety or limits. It is quoted and not interpreted.
- The rest follows from the signature: what is kept is named for each input, and the result and the error only if there is one.
- It replaces only the missing evidence about memory. Where a loan goes, whether inputs overlap, threads and releases need their own statement. If one is missing, the function is left out. A function with such a condition is no function value.

**Steps without a place in the source.** Nobody can acknowledge what the program does not write: the release of an object, a conversion, a step of a loop, the end of a task. If such a step of a library needs a condition, it is left out, or a native file with rules offers it:

| Step | Without written rules or a row in our list |
| --- | --- |
| release of a struct of a library | The struct is left out, with the functions that need it. Types with a form of the language, such as `String` and `List`, are not concerned: the runtime owns their release. |
| a loop over an iterator of a library | left out |
| text of an error of its own type | belongs to the acknowledged call, and its text says so. The handler writes the text of the error at once and gives the error up, so nothing of it is left later. |
| conversion of an input or a result | none calls code of a library: the forms are the same types (section 4) |

**Access.** A link states for each input whether it is for reading or for change. Only `weaken` may stand between the program and the library, never the other direction (rule G2). An input for reading of which a loan is returned gets the place and not a value, because Mojo passes small types by value ([values.md](values.md), section 3).

## 6. Links

A link has the package, the module, the owner, the name, the parameters that have to be written, the native type of each input, and one conversion for each input and the result.

**Only one overload may fit.** Mojo chooses again in our output. The backend gives a function to a variable of the exact type, and Mojo then takes the overload with that signature:

    var show: def(Int64) thin -> String = pick

This chose correctly between four overloads, also where one of them is generic (P16). It costs nothing after optimization. For a method and for a function with parameters, the parameters are written, `each[T=String, N=3]`, and the inputs get their exact type. If two overloads of the library would still fit equally, `links` finds this from the full list of overloads, and the function is left out.

## 7. Native files

`render.mojo` beside `render.ts` implements its external declarations. Step 1 runs `mojo doc` for this file and compares each declaration with the function: name, conventions, types, `raises`. A difference is an error at the declaration. The author's rules are in `render.rules.json` as part 14 says.

A native file uses ordinary types of Mojo, those of section 4. It can import the runtime for one purpose, to give a result later: `Pending` for the result and `Sender` for the other thread ([suspension.md](suspension.md), section 4).

## 8. How the functions of the interface are used

The names are those of `docs/guide/frontend.md` in tsonic (branch `modules-frontend`).

| Function | By the reader |
| --- | --- |
| `wantedModules`, `spelledMembers` | come from the shared command. The reader gets all rows at once and starts `mojo doc` once for each package. |
| `answerMissing` | comes from the shared command: a file of the program is not there |
| `answerUnknown` | no package has the name; the reason names the folders that were searched |
| `describeModule` | one for each module of a package that something is used from |
| `declareItem`, and `declareMember` (part 14, not yet in the interface) | the text in Tsonic. The id is instance, module, owner, name and the signature as Mojo writes it. |
| `referTo`, `passOn` | a type of another module; a name that `__init__.mojo` passes on. The JSON gives the path of each type. |
| `stateRequires`, `stateThread` | always, because both have to be stated: section 5 |
| `stateFact` | `fails`, `keeps`, `escapes`, `accepts`. `ends` and `reenters` are not stated, so they have their careful values. |
| `stateWrites` | for a `mut` input: `replace` after success, and after an error if the function can fail |
| `stateCalls` | for an input that is a function: section 4 |
| `stateText`, `stateNumber`, `stateTruth` | never: Mojo has no types for single values |
| `omitItem`, then `omittedInput` or `omittedKind` | every overload without a form: its owner, name, number of inputs and reason. For each input its type if it has one in Tsonic, else one of the kinds `text`, `number`, `truth`, `list`, `function`, `object`, `null` if that is certain. |
| `nameItems`, `nameItem` | the external declarations of a native file |

Ambient modules, files for one target (`name.mojo.ts`) and names of installed Tsonic packages are finished in the shared compiler and its command. Nothing of them reaches the backend: `Program` has only the module that is in force.

## 9. Example

`import { each } from "shapes"` with the function

    def each[T: Copyable, //, N: Int](items: List[T], mut count: Int, var last: T) where conforms_to(T, Deinitable)

gives

    export declare function each<T extends Copyable, N extends comptime<int64>>(
        items: T[], count: mut<int64>, last: owned<T>): void;
    facts  fails no; requires nothing; thread program; count writes replace; items, count escape no; last keeps yes

and the call `each<string, 3>(names, n, "c")` becomes `each[T=String, N=3](names, n, String("c"))`.
