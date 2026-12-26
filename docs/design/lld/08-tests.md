# 8. Tests

The tests run after a piece of work is written, not after each change.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `<group>.test.mjs` | one group of section 2 | |
| a folder with the name of the group | its programs, expected results, packages | |
| `architecture/rules.ts` | the order of the folders and the reading of the list in [part 1](01-output.md#1-directory-structure) | the disk |
| `support/adapter` | entries of a checked program and links of the shared tests | expected results |
| `support/boundary` | native operations used by shared cases and their links | outcomes and user libraries |
| `support/target` | a Tsonic target file for a boundary operation that uses a program type or returns a function | calls, outcomes, case names |
| `support/build` | `mojo build` with the limits of section 7 | |
| `support/program` | compiles the sources of a folder and writes the output | `mojo build` |
| `support/natives` | the functions of the native files in `programs`, as the reader of descriptions gives them | the reader |
| `support/client` | installation, build and execution of a library client, section 8 | the clients and their expected results |
| `support/command` | the command, built once, and packages that it builds | |
| `support/environment` | a folder as pixi makes it, with Mojo and packages | pixi |
| `support/emission` | every accepted case with its outputs, that it has no entry, or why the emission failed | Mojo |
| `support/entries` | the groups of entries that a single output can export | what the shared case expects |
| `support/signatures` | the kinds of types, the places of a signature, and which pairs the language refuses | the emission |
| `support/join` | many cases as one program | |
| `support/immediate` | exact results when an ended task is awaited on Mojo | cases that need a pending task |
| `support/patterns` | patterns, texts and what Node finds, for `test/runtime/pattern.mojo` | |
| `support/blocks.c` | counts blocks of the heap | |

## 2. Groups

| Group | Proves | How |
| --- | --- | --- |
| structure | section 5 | reads files |
| selection | only selected functions require links, distinct module paths, native representations, requirements and refusals | calls the public emission API with checked programs |
| output | the text of small bodies, one for each row of the tables in the design; codes of refusals with their places | compares texts |
| runtime | each file of the runtime at its limits, process events with exact exit status, output and error | programs in Mojo, with `-O3`, and with `-O1` and the address checker. Those with threads also run with the thread checker. |
| programs | shared applications with native printing, tests of the loop and the foreign interface, checks for live blocks and sanitizer errors | `mojo build`, section 4 |
| lifetimes | holder and control path combinations, frame and worker lifetimes | section 10 |
| cases | the results of the shared cases | section 3 |
| libraries | package discovery, origins, declarations, omissions, calls and the list for Mojo's own library | small packages and recorded tool responses for incomplete or unsupported signatures |
| contract | the shared command cases with the invented target, and new applications and libraries with the real command | the command built for Node |
| command | what the command writes and says | runs the command in packages |
| self | the compiler that Mojo built compiles itself, and its output is that of the compiler on Node, byte for byte; it works without Node | [part 7](07-command.md#6-how-the-command-is-built). The command needs `node:fs`, `node:path` and `node:process` on Mojo. `test/platform` has the few functions that it uses, so the test needs no library of another repository. Only with `TSONIC_SELF=1`, because it takes 9 GB and many minutes. |
| cost | time and number of blocks against Mojo written by hand | section 6 |

**What each kind of proof shows.** A test shows that a form works. That the design holds, and that a rule is checked in the right place, is shown by reading the source.

## 3. Shared cases

- **Every accepted case with an entry has an output**, also without a call: a case in which something is only declared shows forms that no call needs. A case that exports two functions under one name is compiled once for each of them, because both together are refused ([part 1](01-output.md#8-selection)). Mojo builds the outputs without a call. The test counts apart what it did not do: a library whose main modules export no function without type parameters has no entry, and its output is refused with MOJO_EXPORT. The shared case states an empty list of exports. The adapter checks every stated list against the entries in order. It refuses a library with no entries unless the case states that explicitly. A case with functions of an external library gets links with invented names and is only emitted.
- **Each kind of type in each place of a signature.** `support/signatures` writes small libraries: a number, a text, classes with and without a hook, an interface with and without a class, a union, a list and so on, each as input, result, field, item of a sequence, result of a task, and input and result of a function value and of an interface. Nobody calls them. Each has to be accepted by the shared compiler, emitted and built. The table names the pairs that the language refuses.
- The cases of the shared compiler that have calls are compiled, and their results compared. All of them run twice: as a user builds them, and with `-O1` and the address checker. No call may leave a block of the heap behind.
- A case that Mojo refuses is taken out of the program with its first error, and the others are built again. So one run shows every failure.
- Many cases are joined into one program, because each build takes 3 s before it compiles anything (P13). Each case has its own folder of modules in it. The caller resolves aliases of the prelude in input and result types back to their names in the prelude. An alias is local to the module that imports it. Records and unions of each case are in a module of that folder. Rename only the module in an import and the type at its use in the driver. Write each argument character once, escaping control characters, quotes and backslashes. Neither naming nor escaping can change program text or argument values.
- Build both programs as in [part 1](01-output.md#9-files-of-a-build). Choose common floating-point examples whose results are independent of contraction.
- **No list of exceptions.** A refusal, a failure of `mojo build` and a wrong result always fail.
- **Native callback isolation.** Use one function type inside a class, a union, a list, a record and a capture beside a native call with that signature. The aggregate representation remains the same. A retained native owner must be consumed even on failure.
- **The boundary module.** Select its target file before the ordinary check of a project. Keep the public names, callers, calls and expectations of the shared suite. The Tsonic bodies in `boundary.mojo.ts` implement the operations whose declared shapes only the program can name. They link the same native operations for observed effects. The remaining operations use native links directly, including operations on handles, methods, state, generic classes and callback inputs.
- **A pending task.** The [shared adapter contract](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#the-adapter-of-a-target) gives the declaration of `later`. The adapter links it to a native function taking the current loop and returning `loop.sleep(0)` as a `Pending[NoneType]`. Completion requires a later turn. No order is assumed between independent waits. Every test uses the shipped runtime unchanged.
- **Native calls.** `support/boundary` links each used declaration of the shared boundary module. Its native file declares a trait for the integer callback, just as a package would. A read invokes the function directly. A kept function runs in a zero-delay handler that gives its result to the waiting caller and ends the function on both exits. Use the generated type of a transaction. The two overloads, receiver, constructor and method all use ordinary links.
- **State between calls.** The calls of a case using the boundary module share one loop. Its state records numbers in order. `notes` moves the list out and leaves an empty one. `drain` takes the same list and adds its numbers. Compare all results and check the heap after the last call releases the loop. Other cases keep the per-call heap check. Print fixed arrays in the same order and format as lists.
- **List arguments.** The shared call supplies nested lists as arrays. Write the items in order with the element type of the declared `List`, recursively. An empty list still has its declared type. Give a mutable argument a variable of its declared type. For a list of owners that the call empties, let Mojo require explicit disposal of the list, and fail if any item remains. Reject a list where another input type is required.
- **Calls that fail before returning an object.** The driver must be able to call the function and report the failure even when the type of a normal result has no representation in the case format. A fallback printer reports an unsupported result only if it receives one. No printed result can count as an exception. Do not choose the printer from the expected outcome.
- **An ended task.** Mojo continues at once ([part 5](05-tasks-and-threads.md)). A failure in the finalizer is already held by the task. Dropping that task cannot run its finalizer again. `support/immediate` covers a task in a hook, a task in a container, replacement, a handler reached only on close, other drops during a failure, return or construction, a finalizer before release of the result, a return in a finalizer and the close of a suspended sequence beside an ended task. Check the exact value, error and release trace in both builds, and count blocks after every call.
- **Generated sets.** Use the shared generators, including signatures. Measure each set before including it. Choose a fixed seed and an ordinary sample that keep the complete suite on the reference machine within about 25 minutes. The release run can increase the sample. Record counts of programs, calls and refusals. The adapter selects entries and links for each checked program. It groups outputs to fit memory, decodes one result per call in order and reports the first diagnostic of each rejected output. Neither a missing output nor a failed build can count as a language error.
- **Closure environments.** Run the shared cases for a completed task, a real wait, repeated waits, handover to an awaited call, an object field and both kinds of generator. Include automatic text in a loop, a straight line and a branch with the call outside it. Compare optimized output and output under the address checker. Substituting a temporary for the enclosing place must stop emission.
- **Four forms of a generic function.** `cases.test.mjs` takes the first eight seeds, including the refusal at seven and the closure release at eight. `TSONIC_FULL=1` takes all 37 seeds. Each accepted program runs at both optimization levels with the same comparisons as the corpus.
- **Nested releases and chains.** The ordinary run takes the first twelve nested release seeds, the first two tree seeds and both orders of the direct chain and the outside-first order for shared values, mutexes, interfaces and closures. The release run with `TSONIC_FULL=1` takes all 80 nested programs, 24 tree seeds and 18 chains. Both runs use the full depth of each chain.
- **Loans of constants.** Run all the shared choices, with the address checker and in the optimized build. Compare each result in both.
- **Applications and commands.** For a complete program build the files with the linked native operations and pass the arguments to the resulting application. Return the exit code and both streams. For the [shared command cases](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md#10-tests) provide the command with the invented target and the actual command with its environment and printed build line. The shared steps check the files, findings and recovery. Tests of the form of Mojo packages, the native files and the command building itself belong here.

### Evidence for the backend

Run every shared rule and the common check of the forms reached from calls in [part 12](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#evidence-for-a-rule-a-form-and-a-target). The adapter does not sample the corpus. The exact pending list must be empty before release.

Collect Node line and branch coverage of the emitter over the target tests, including files that no test loaded. Account for generated emitter positions at their authored source. For the Mojo runtime use line and branch coverage when the pinned tools support it. Otherwise require every runtime function to be used by the output of at least one program that runs. A file included in the build or a declaration alone does not count.

Check each boundary in its existing suite. Selection rejects entry numbers outside the unsigned 32-bit range. A recorded declaration of a read span with an extra type argument gives no form. The cost tests inspect the four checks of a nested list update with arithmetic in the subscript and the moves of two spread prefixes, including elements with cleanup. A call taking two loans and returning a slice must remain in the spread, even when its arguments start with a full slice of the destination. A local object that holds a slice of the destination cannot prove its data disjoint. Each process hook may be installed once. The runtime test attempts a second registration in its own process and checks the termination and its reason.

Each gap needs an exercising program, removal of the unused code, or a recorded location and invariant showing why only a compiler defect can reach it. A missing reason or a stale entry fails. An aggregate percentage cannot satisfy this check. Verify the check with an unused runtime function.

## 4. Native runs

The command on Node emits the Mojo compiler. Build that output with Mojo, run the resulting compiler on the same package and build the output again. Run this second compiler once more. Give each generation a fresh output directory. Compare each relative path, the raw bytes of files including the manifest and the runtime, and the targets of native symbolic links with the reference. A missing, additional or different entry fails the test.

The self-build test also builds the JavaScript target with this host. The executable runs the JavaScript command cases with `TSONIC_JS_NATIVE`. The checks compare the generated compiler to the output of Node and its next generation, and compare messages for a source with characters of different widths. With an empty tool path pure Tsonic still builds and a native JavaScript file gives one error naming the file.

| Programs | Built with |
| --- | --- |
| all of `programs` | `-O0` and `-O3`, with native arithmetic. Results and traces must be equal. |
| those with loans or releases | also `-O1` with `--sanitize address` |
| those with threads | also `--sanitize thread` |

- The address checker reported no lost block by itself (P6). So `blocks.c` replaces the two functions of Mojo's own runtime that allocate and free, and counts. `malloc` would show nothing, because Mojo does not use it.
- At program exit the test reads the count atomically. [Workers can still be releasing storage](05-tasks-and-threads.md). While the count is nonzero the test reads it again every millisecond for at most two seconds. It requires zero. A program that deliberately keeps one block checks that the test reports it. The loop itself never waits for workers at exit.
- With Mojo 1.3.0, `--sanitize address` missed the loan of an ended stack value in [P32](../measurements.md). Check the input of each address operation on the output tree as it is built for cases, generated sets and libraries. It must be a name with storage, a receiver, a part of a place or the place behind a pointer. Its Mojo type must already be the type being lent. A mismatch is an internal compiler error, as an implicit conversion would make a temporary. A literal, a conversion or a call returning a value has no such storage. A temporary may be read within a call if its loan ends there.
- A program is refused if `mojo build` warns, except for the three warnings of [part 1](01-output.md#5-printer).

## 5. Structure

- The list of part 1 and the disk agree in both directions.
- A folder imports only from earlier ones, no file imports in a circle, and nothing is declared without a use. These rules, and the limits for functions (60 lines, five inputs, eight for `src/index.ts`), are those of the shared compiler. Functions should have less than 40 lines.
- No authored file has more than 600 lines: TypeScript, JavaScript, Mojo and C, also in `test`. A last line without a line break counts once. The number replaces no review of what a file owns.
- Every link between the pages of `docs` leads to a page and a section that exist, and no page has more than 600 lines.

## 6. Cost

- For a tagged union of scalar and small struct values, check that Mojo supplies the copy and no explicit destructor is emitted. For a union that also has two arms containing text, count the tests in the chain for copying, copying a loan, lending and ending. The shared union programs exercise each form.
- The cost suite counts the emitted release steps and the size of the body per failure site for 10, 20 and 40 owners. A run cannot place a release tail inside a Mojo `finally`. The shared program fails after each of 40 acquisitions and checks the complete release order and which failure arrives. See the [build measurements](../measurements.md#4-release-runs-in-a-fetch-client).
- Extend a local text and a field by ten bytes ten million times each. Compare the byte count, the allocations and the time against the same loops in Mojo. The time limit is 1.2 times for each. Check the emitted writes separately so that a regression cannot run a quadratic benchmark.
- The limit is 1.1 times for numbers, loops, calls and lists, 1.2 times for a sort by exchanges, whose positions are checked twice, 1.5 times for the items of a sequence and for maps, and 1.5 times for five nested awaits. The sequence is compared with a struct whose `next` is a call, because a sequence can leave its function; a struct that stays in its loop is 2.5 times faster still. The awaits are compared with frames that are written by hand, one block for each.
- The number of blocks must not be larger than by hand, except for the frame of one sequence or task, which the optimizer removes from the program by hand.
- Each function runs 15 times and the best time counts. The inputs come from outside, so that Mojo cannot compute the result while it builds.

- The `operations` pair in `test/cost` measures a call through an interface, a function taking a closure, joining 100,000 parts, finding and cutting text in short inputs and in one million bytes, comparing text, spelling a number, a list of records, counting words, removing map entries, a union, an optional, a caught error and a shared owner. `lists/counted` already measures number keys. Use the same operations, inputs and answer with ordinary Mojo traits, closures, collections, `Variant`, `Optional`, errors and `ArcPointer`. Build at `-O3` and compare answers before timing and allocation limits. Repeatedly choose a shared owner by the preceding result so that the calculation cannot reduce to multiplication. The time limit for these operations is 1.5 times the handwritten program. The short cut in a million bytes alone has a limit of 1.6 times because two searches in that text with checked positions measured 1.52 times the handwritten loop using byte offsets directly.
- For a size comparison build each operation twice at `-O3` with the same driver and one implementation at a time. Print the result. Record the byte counts of both executables alongside time and allocation counts. Use the same link options. The timed pair in one executable cannot give the size of either program on its own.

## 7. Limits of a run

Every build and every program runs with a limit for memory (8 GB), without swap, with a limit for processes and processors, and with a limit of time. A program that is stopped by one of them has failed.

## 8. Clients of installed libraries

The reference library owns the programs, data, local servers and comparison in its `test/run.mjs`. It supplies the absolute path of `test/support/client.mjs` as `TSONIC_DRIVER` and the root of the provider as `TSONIC_PROVIDER`. Each provider lists the clients that still need a module and names that module. The runner fails a listed client that passes. The driver knows neither this list nor any client name.

- `await runClient(folder, provider, options = [])` takes two absolute paths and optional arguments for the printed Mojo build line. The ordinary build needs none. Use `["-O1", "--sanitize", "address"]` in a second fresh folder for the address checker. The runner has written `src/main.ts` and the data of the client in a fresh folder. The driver writes the package description and creates an environment there with `support/environment`. It takes the unscoped name and version from the provider's package and installs only `tsonic.json` and `src` under `share/tsonic`. A client can live under the provider's own temporary folder.
- For a group of clients, `TSONIC_MOJO_COMMAND` names the absolute path to the command built once for the group. Under `TSONIC_MOJO_SCOPE=inherit` all child processes stay in the same guarded user scope, sharing its processor, memory, process and time limits. Require a finite memory and process limit, zero swap and restricted processors. Each child also has the time limit of section 7. Without these settings the driver builds its command and gives each child its own scope.

- The driver uses the command of `support/command`, built once. It runs `build`, the build line that the command prints and the resulting application in the client's folder. These steps are asynchronous so a local server in the runner can answer the client. Each has the limits of section 7.
- The result has `ok`, `code`, `output` and `errors`. A successful build also gives `command`, the absolute application path in an argument list for another run of that installed client. A normal exit gives `ok: true`, the numeric exit code, standard output and standard error, including line breaks. A build failure gives `ok: false`, code `"build"`, the numeric exit status of the failed command in `buildCode` and the diagnostics. Failure to execute or a limit also fails the run. Only an application exit can satisfy a test of an error exit.
- Before choosing the number of concurrent builds, measure elapsed time and peak memory of one client at low optimization and at `-O3`. Keep simultaneous builds within the available memory. Run the affected group during work and the complete set at the end of the group.

## 9. Handbook examples

The shared compiler owns the handbook, fences and outcomes in [part 10 §5](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/10-self-build.md#5-handbook). Its checker with `--target=mojo` calls `test/support/handbook.mjs` in this checkout. Use the client environment, command and printed build line of section 8. The driver supplies the Tsonic caller for a page, with each project's files unchanged in a separate folder. It checks each value of a list of calls separately, takes a task at each `await` and compares an error by its message. Run a program that prints, a project with its own commands or a check of acceptance or refusal in its own folder. The checker compares the exit status, output and diagnostic codes. The ordinary limits apply to all builds and runs.

## 10. Combinations and lifetimes

**Where a value is held.** Run both sets of the shared `generated/combinations`
with the adapter of section 3. A function that borrows, one that owns, a loan,
an owner, an interface value and a guard each occur in an `if` arm, a `switch`,
a loop with `break` and `continue`, a `try` with `catch` and `finally`, across
`await`, across `yield`, in a task and at a thread boundary. Check all 48 pairs.
An owner, an owning closure or an interface can stay in the frame. For the
other three, check the refusal to cross and use a separate value on each side.
At the thread boundary check the `Sendable` requirement. A program in
`test/programs` also runs the legal forms on a worker with its own loop.
Only the input and the result cross threads. Compare the values and the
observed releases, including a second lock after releasing a guard.

**What Mojo cannot check.** Use the [rules of part 3](03-loans-and-releases.md#5-rules-for-loans)
and [frame layout](05-tasks-and-threads.md#2-the-frame). For each rule name
the operation, its owner and a program with a result, trace or refusal that
distinguishes a broken implementation. Reuse existing programs. Spread the
different storage layouts over the pairs and the lifetime tests.

- Check wildcard origins through local and projected places, weakened access,
  disjoint inputs, optional and tagged loans, a captured loan and a call
  through an interface. A conflicting write, escape or overlapping loan must
  fail in the shared compiler.
- A move through a pointer leaves an empty place. Fill it, then check that
  both owners end exactly once and in order. Exercise `placeas` on a struct
  with origins and a frame that resumes or closes. Check both the value behind
  the loan and the cleanup of its owner, including an unreceived result.
- Check a loan of an unnamed input across a real wait, and a named loan
  refused there. Observe the last use of an environment after a branch or a
  wait. Drop a pending task or sequence only in a Mojo test. For a background
  task check the refusal of a caller's loan, normal return from the entry
  before completion and release of the result by the loop.

Run the accepted cases as in section 3 and the programs as in section 4.
A diagnostic, an exact release trace and the count of live blocks cover
errors the address checker alone can miss, in particular P18 and P32.
