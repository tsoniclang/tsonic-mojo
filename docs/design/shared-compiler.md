# What the shared compiler lacks or should change for Mojo

In the order of importance for the interface that is being built. "Without it" says what this backend would do instead.

| | Subject | Needed for | Also useful for |
| --- | --- | --- | --- |
| S1 | nesting for a target that reads operands late | slice 1 | any target that passes references |
| S2 | the end of automatic values in storage that the platform does not follow | tasks, sequences, flags | Rust, CIL if a frame holds a block of its own |
| S3 | suspensions as data; known tasks and sequences; loans that are made again | tasks, sequences | CIL, Rust |
| S4 | whether an environment outlives its function | closures | CIL, Rust |
| S5 | three facts for each closed type | slice 2 | CIL, Rust |
| S6 | code in the backend for JavaScript that belongs to all | slice 1 | all |
| S7 | category of a library type that can be copied | libraries | Rust |
| S8 | order and texts at the start and end of a program | slice 1 | all |
| S9 | release of long chains | classes that contain themselves | all native targets |
| S10 | native code that gives a result later | async with libraries | CIL, Rust |
| S11 | an exact statement of three text rules | text | all |

## S1. Nesting when operands are read late

**Reason.** `nesting` says which temporaries can be written at their use. It assumes that a target reads operands from left to right. Mojo passes a variable by reference and reads it when the function or operator runs.

**Example.** `return a + bump(a)` with `bump(x: mut<int32>)`. Core is `t1 = Copy a; t2 = Call bump(Borrow a); t3 = t1 + t2`. `nesting` allows `t1` at its use. JavaScript and IL then give 2. Mojo gives 12 (P3). The same holds for texts and for inputs of a call.

**Form.** `nesting(verified, reads)` with `reads` as "in order" or "at the operation". In the second case a `Copy` or a loan for reading of a place is not nested if an operation between it and its use can write, move or lend for change that place or a part of it. The walk has these facts already.

**Without it:** every `Copy` of a place gets a name as soon as a later operand is a call. That is correct and makes the output longer. It costs no time at run time.

## S2. The end of automatic values in a frame

**Reason.** Values that are copied by themselves have no release in the plan: "no release at all". For a `string` in a local variable Mojo frees the text. In the frame of a task, in an environment on the heap and in the storage of a conditional owner, Mojo does not know whether the field is filled. The text would never be freed.

**Example.**

    function* pages(n: owned<int32>): Sequence<string> {
        const title = heading(n);            // a long text
        for (let i: int32 = 0; i < n; i += 1) yield title + show(i);
    }

If the loop over `pages(3)` is left by `break`, `title` lives in the frame. The `closed` edge of the `yield` does not name it.

**Form.** For slots in `live`, the exits also list values whose type owns memory although they have no cleanup, marked `plain`. The mark exists. What is missing is that types such as `string` are listed at all, and an answer `ownsMemory(type)`.

**Without it:** the backend computes the ends itself from `live` and the exits. That is a second plan of releases, which should not exist.

## S3. Suspensions as data

**Reason.** A target without coroutines that can be used needs, for each body that waits: the number of each suspension; the slots that live across it (`live` has them); and the chain of blocks from the root to it. It does not need a body that is cut into states: keeping the written loops was up to 1.6 times faster (P11).

Two answers are missing:

1. **Which function made this task or sequence.** `for (const x of numbers(3))` can have the frame of `numbers` in place, without a block and without a call through a pointer. With the frame in place, five calls that wait cost 1.4 ns instead of 119 ns. `verify/suppliers` answers this for functions: a slot that exactly one operation fills. It should answer for a call of a known async function or generator as well, for closed instances, in `Program`.
2. **Loans that cross.** In `use(new P(1), await step())` the loan of the temporary lives across the `await`. A frame can be moved, so the loan must be made again after it. `Program` should give for each suspension these loan slots with their place. `Suppliers.temporary` knows it.

**Without it:** the backend looks for both itself, in a second analysis of the same facts.

## S4. Does an environment outlive its function

**Reason.** Part 6, section 9 leaves this question to the first target that can keep an environment in the frame. This is that target.

**Example.** `rows.each((row) => { total += row.size; })` needs no block. `return () => count` does. Both are a `ClosureBuild` whose value goes into an input or a slot.

**Question.** For each `ClosureBuild`: can the value, or a copy or part of it, exist after the activation that made it has ended? "No" if it goes only into slots of this body, into inputs that are lent, or into inputs whose function does not keep them (`keeps`). "Yes" if it is returned, stored in a place that stays, yielded, given to a task that is not finished in this body, or passed to an input that keeps it. An environment inside of a frame that can be moved counts as "yes".

**Form.** `Program.outlives(operation)`: true or false. The same question fits an `InterfaceBuild` that owns its object.

**Without it:** a block for each closure that is not passed on directly.

## S5. Three facts for each closed type

| Fact | Example | Used for |
| --- | --- | --- |
| contains a loan, also through functions and interface values | `class Cursor { row: borrow<Row> }`, and a class with a field of type `Cursor` | a struct in Mojo needs an origin parameter exactly then, or it does not compile |
| can be copied bit by bit | `Point` with two numbers, but not a class with a `string` | copies of arrays with one instruction, unions |
| can reach another thread | `Shared<Tree>` where `Tree` holds an interface value | plain counts instead of atomic ones: 3.3 ns for each copy (P10) |

The first is asked inside `program/loans` today, the third in `signatures/threads`. They should be answers of `Program`, like `cleanup(type)`. Also useful: which `@reference` classes contain themselves, and at which field.

## S6. Code that is the same in every backend

The rule of the high-level design says that what a second backend would write again belongs in the frontend. These files of `tsonic-js` contain nothing of JavaScript, according to their design:

| File in tsonic-js | Answer |
| --- | --- |
| layout/bodies, layout/order | a number for each body and slot; the operations in written order |
| emit/outline | the blocks of a body as a tree |
| emit/exits, emit/releases, emit/cases | which exits can happen, lists without releases that do nothing, the different lists of a scope |
| selection/reach, selection/operands | what the selected exports need; the constants of an operation |
| selection/exports | which functions a caller can use, without the rule about `then` |
| the comparison of ids with the table of links (part 11) | missing, double, old |
| the runner of the shared cases, the programs and the recorded order of releases | the same tests for each target |

I expect them in `tsonic/src/program` and `tsonic/test` before slice 1. Copying them would make a second source for the same answer.

## S7. A type of a library that can be copied

**Reason.** Part 14 has the categories value, owner, handle and view. An owner is "only movable". Mojo and Rust have many types that are owners and can be copied by a call: `List`, `String` types, `ArcPointer`; in Rust everything with `Clone`. A copy may be independent or a second name for the same object, and the compiler of the platform does not say which (P16: private fields are not even listed).

**Example.** `struct Options(Copyable)` of a library. As an owner it cannot be copied in Tsonic. As a value it would claim that a copy is independent and that all fields are visible, which nobody has proved.

**Form.** An owner can have the fact `copies`: `no` (careful value), or `yes`, which means that `copy(x)` calls the library, that it can fail if so stated, and that nothing is known about whether the two are independent. So after a copy the checker treats a changing method of one as possibly seen through the other, as it does for handles. Whether that is worth the work can be decided later. The form of the answer should allow it now.

## S8. Start and end of a program

One rule for all targets for: what `main` can be (without inputs? async?), the exit code, the text of an error that nobody caught, and where it is written. Each backend decides this today in its own start file. Proposal: exit code 1, one line `Error: <text>` with the place, on the error output.

## S9. Long chains

**Reason.** Releasing a class that contains itself runs one release inside another. With a list of a million nodes a native stack ends. The program has done nothing wrong, and no error can be caught.

**Example.** `@reference class Node { next: Node | null; }`, a chain of a million, and the first one goes out of scope.

**Question for the language.** Either the depth is a limit that is documented, or a class can be released in a loop where the last part is the next object of the same class. The second needs the fact that the hook of the inner object cannot see the outer one, which the shared compiler can prove and a backend cannot. I propose the second as an answer of `cleanup(type)`.

## S10. Results that arrive later

`protocol` of part 14 has no values yet. For this target the only source is native code. It needs: one owner on each side, one of them can go first; the result or an error is stored once, on any thread; the driving thread is woken; after a close the native side releases a result that comes late. I propose these four sentences as the first value of `protocol`, `"settled by native code"`, for all targets without a common type for asynchronous results.

A task may go on in another thread by the rules of `SEND01`. This target always goes on where the outermost task is driven. If the language ever promises more than "may", it should say so.

## S11. Text

Part 18 says "by the rules of Unicode". Three places need an exact word, because platforms differ:
1. **`trim`**: the property White_Space of Unicode, or that of JavaScript, which also removes U+FEFF.
2. **`lower`** of `Σ` at the end of a word: `ς` in the full default mapping. Mojo gives `σ` (P4), and this target will use its own table.
3. **Which version of Unicode.** With tables of our own in the runtime, the version is ours. If that is wanted for all targets, the tables could be one list in `tsonic/src/platform`.

## What fits and needs no change

`exits`, `replaced`, `continuations`, `flags` and `cleanup` are complete for a target that writes the releases itself and lets Mojo check them. `fails` and `completes` decide about `raises`. The three ways of a loop to go on, and the step of a sequence with three results, map to Mojo directly. The rule that no loan crosses a suspension is what makes frames in place possible. The ids and the check of links in the backend fit.
