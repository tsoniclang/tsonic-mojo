# What the shared compiler lacks or should change for Mojo

"State" is the result of the review of 2026-12-23 (letters A-413 to A-415 and the answer of the coordinator). An accepted answer belongs to `Program` and is built before the slice that needs it. The backend does not compute it itself in the meantime.

| | Subject | Needed for | State |
| --- | --- | --- | --- |
| S1 | nesting that freezes the whole calculation of a place | slice 1 | accepted in the form below |
| S2 | what is filled at each exit | tasks, sequences, flags | accepted |
| S3 | loans and suspensions as data; who made a task; who can start one | loans, tasks, sequences | accepted; "can start a task" is new |
| S4 | whether an environment outlives its function | closures | accepted |
| S5 | facts for each closed type | slice 2 | accepted with the limits below |
| S6 | code in the backend for JavaScript that belongs to all | slice 1 | accepted, before slice 1 |
| S7 | category of a library type that can be copied | libraries | accepted: the fact `copies`, careful value `no` |
| S8 | order and texts at the start and end of a program | slice 1 | accepted, written into the shared design by the coordinator |
| S9 | release of deep structures | classes that contain themselves | for Jeswin to decide; proposal below |
| S10 | native code that gives a result later | async with libraries | accepted with the rule about threads |
| S11 | an exact statement of three text rules | text | accepted, written into the shared design by the coordinator |
| S12 | loans in owned inputs of async functions | tasks | new; found by the review (A-413) |

## S1. Nesting when operands are read late

**Reason.** `nesting` says which temporaries can be written at their use. It assumes that a target reads operands from left to right. Mojo passes a variable by reference and reads it when the function or operator runs.

**Example.** `return a + bump(a)` with `bump(x: mut<int32>)`. JavaScript and IL give 2. Mojo gives 12 (P3).

**Form.** `nesting(verified, reads)` with `reads` as "in order" or "at the operation". In the second case a read is nested only if its whole calculation stays the same until the use:

| Part of the place | Example that must not be nested |
| --- | --- |
| the root | `a + bump(a)` |
| an index | `a[i] + bump(i)` |
| a parent | `o.inner.value + replace(o)` |
| another loan that can reach the place | `a[0] + set(p)`, where `p` is a loan of `a` |
| the owner | the owner is moved in between |

A change can also come from a call through a closure or interface, from a hook that runs in a release, and from an operation behind a branch. A conversion that changes nothing and a call that returns a loan count as reads of the place. Without a proof that nothing touches the place, the answer is "not nested".

- The value that is kept is independent. A real loan keeps its place and its access; then its base and its indexes are what is kept.
- Checks and errors keep their order.
- This is a property of evaluation only. Whether an address, a copy or a block can be left out are other questions with other answers.
- Test: the same program with and without nesting gives the same trace.

## S2. What is filled at each exit

**Reason.** Values that are copied by themselves have no release in the plan: "no release at all". For a `string` in a local variable Mojo frees the text. In the frame of a task, in an environment on the heap and in the storage of a conditional owner, Mojo does not know whether the field is filled. The text would never be freed.

**Example.**

    function* pages(n: owned<int32>): Sequence<string> {
        const title = heading(n);            // a long text
        for (let i: int32 = 0; i < n; i += 1) yield title + show(i);
    }

If the loop over `pages(3)` is left by `break`, `title` lives in the frame. The `closed` edge of the `yield` does not name it.

**Form.** `Program` gives for each exit, also `closed`, all slots that are filled there, with the flag of each slot that is filled only on some ways, the control that is saved while a finalizer runs, and the releases that are still to come. It gives them for every type. Which of them own storage is a question for the layout of a target: a `string` is a plain reference on one target and storage on another. So the backend leaves out what costs nothing on its target.

## S3. Loans and suspensions as data

**Suspensions.** For each body that waits: the number of each suspension, the slots that live across it (`live` has them), and the chain of blocks from the root to it. A body that is cut into states is not needed: keeping the written loops was up to 1.6 times faster (P11).

**Who made a task or sequence.** `for (const x of numbers(3))` can have the frame of `numbers` in place. `verify/suppliers` answers this for functions: a slot that exactly one operation fills. It should answer the same for a call of an async function or generator, for closed instances. For a task the backend also needs whether it lives across another suspension than its own `await`; if so, it must be able to go on alone ([suspension.md](suspension.md), section 3). This follows from `live` and the supplier.

**Who can start a task.** Mojo has no variables outside of functions, so the loop has to be an input. `Program.starts(instance)`: does this function, or one that it calls, start a task? Hooks and other releases count. For a function type or an interface the answer is that of all functions that can be behind it. The answer "yes" is always correct and costs one input.

**Loan flow.** For each loan: its access, all its possible sources, its last use, and for two loans in one call the proof that they do not overlap. The checker has these facts. This backend uses them to check its output (rules G1 to G7 in [values.md](values.md), section 3).

**Loans that are made again.** In `use(new P(1), await step())` the loan of the temporary lives across the `await`. `Program` gives for each suspension these loans with their temporary and the slots of the evaluated projections.

## S4. Does an environment outlive its function

**Reason.** Part 6, section 9 leaves this question to the first target that can keep an environment in the frame. This is that target.

**Example.** `rows.each((row) => { total += row.size; })` needs no block. `return () => count` does. Both are a `ClosureBuild` whose value goes into an input or a slot.

**Question.** For each `ClosureBuild`: can the value, or a copy or part of it, exist after the activation that made it has ended? "No" if it goes only into slots of this body, into inputs that are lent, or into inputs whose function does not keep them (`keeps`). "Yes" if it is returned, stored in a place that stays, yielded, given to a task that is not finished in this body, or passed to an input that keeps it. An environment inside of a frame that can be moved counts as "yes".

**Form.** `Program.outlives(operation)`: true or false. The same question fits an `InterfaceBuild` that owns its object.

## S5. Facts for each closed type

| Fact | From `Program` | From this backend |
| --- | --- | --- |
| contains a loan for reading, a loan for change; also through functions and interface values | yes, as two answers | the origin parameters of the struct |
| can be copied bit by bit | whether the meaning allows a copy that runs nothing of the program | whether the form in Mojo contains nothing that owns storage |
| the counts of a `Shared` can be plain | a proof for the whole program that no owner of the block, and no `Weak`, reaches another thread. Everything that goes to external code counts as "reaches". | nothing |

`Sendable` is a permission and does not say what the program does. So it is no reason for plain counts. Until the proof exists, counts are atomic, which costs 3.3 ns for each copy (P10).

Also useful: which types contain themselves, and at which field.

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

They come into `tsonic/src/program` and `tsonic/test` before slice 1. Copying them would make a second source for the same answer.

## S7. A type of a library that can be copied

**Reason.** Part 14 has the categories value, owner, handle and view. An owner is "only movable". Mojo and Rust have many types that are owners and can be copied by a call: `List`, `String` types, `ArcPointer`; in Rust everything with `Clone`. A copy may be independent or a second name for the same object, and the compiler of the platform does not say which (P16: private fields are not even listed).

**Example.** `struct Options(Copyable)` of a library. As an owner it cannot be copied in Tsonic. As a value it would claim that a copy is independent and that all fields are visible, which nobody has proved.

**Form.** An owner has the fact `copies` with the careful value `no`. `yes` says one thing: the copy is **independent**. A change of one can never be seen through the other. It comes with the operation that copies and with what is true of the new owner: whether the copy can fail, which loans it contains, how it is released, and whether it has to be finished.

- Mojo's trait `Copyable` does not say that a copy is independent. So the reader answers `no`, and `yes` can come only from written rules for the package.
- A copy that is a second name for the same object, as with `ArcPointer`, is not `copies`. It is an ordinary function of the library with a name, and the result has the limits of a handle. If these cannot be expressed, the function is left out with this reason.
- Nothing else follows from `copies`: no copy without a word in the program, no copy bit by bit, and no right to change the thread.

## S8. Start and end of a program

One rule for all targets for: what `main` can be (without inputs? async?), the exit code, the text of an error that nobody caught, and where it is written. Each backend decides this today in its own start file. Proposal: exit code 1, one line `Error: <text>` with the place, on the error output.

## S9. Release of deep structures

**Reason.** Releasing a class that contains itself runs one release inside another. With a list of a million nodes a native stack ends. The program has done nothing wrong, and no error can be caught.

**Example.** `@reference class Node { left: Node | null; right: Node | null; }` with a hook and a million nodes.

**Proposal for the language.** The releases that the compiler generates need a bounded native stack, for every shape: chains, trees with work after each child, and types that contain each other.
- The order is unchanged: the hook, then the fields in reverse order, each one completely before the next.
- The first error is kept, and the rest is still released. Every owner is released exactly once.
- The list of pending work may grow with the depth of the structure. It is on the heap.
- This is no promise about recursion that the program writes itself, also not in a hook.

**In `Program`.** `Cleanup` names the parts through which a type can contain itself. A backend writes a loop with a list for these types and plain calls for all others.

**Tried** (P19): a tree with 524,287 nodes and two chains of a million. The list costs no time compared with calls: 22 ns against 23 ns for each node.

## S10. Results that arrive later

For this target the only source is native code. Four sentences, proposed as the first value of `protocol`, `"settled by native code"`:
1. The result or an error is given once, on any thread, and one of the two sides can end first.
2. Another thread can give only a value that may change its thread, or a sign without a value. A result that is bound to the thread of the owner is made, used and released there. It is never released on the thread of the producer.
3. The program goes on, closes and releases on the thread on which the task was started.
4. After a close, a result that comes late is released, by the owner's thread if it is still there. Closing stops the waiting and not the producer. So an input that is lent cannot be used by a producer that goes on after the call.

**Threads of tasks.** `SEND01` stays in the coming PR. That a task is bound to its thread is a proposal for Jeswin. Until then this target refuses to give a task to another thread.

## S11. Text

Accepted for all targets:
1. **`trim`** removes the characters with the property White_Space of Unicode. U+0085 is removed, U+FEFF stays.
2. **`upper` and `lower`** are the full default case conversion of Unicode, with the final sigma: `ΑΣ` gives `ας`.
3. **One version of Unicode** is fixed for all targets.

Mojo differs in 1 and 2 (P4), so the runtime has its own tables. They should be generated from one list in the shared compiler, so that the version cannot differ between targets.

## S12. Loans in owned inputs of async functions

**Reason.** Part 9 refuses a loan of the caller behind an `await`, because it is not `Sendable`. The frames of this target are correct only if such a loan is refused for its own sake.

**Example.**

    async function show(view: owned<View>): Task<void> { await tick(); print(view.text); }

`View` contains a `borrow<string>`. The caller can release the text while `show` waits.

**Form.** An owned input of an async function or generator must not contain a loan of the caller. This holds after type parameters are replaced, in environments and in interface values, for a value that is used only by a release, and also if the `await` has its result already. The check does not ask for `Sendable`. The narrow exception for temporaries of part 9, section 5 stays.

## What fits and needs no change

`exits`, `replaced`, `continuations`, `flags` and `cleanup` are complete for a target that writes the releases itself and lets Mojo check them. `fails` and `completes` decide about `raises`. The three ways of a loop to go on, and the step of a sequence with three results, map to Mojo directly. The rule that no loan crosses a suspension is what makes frames in place possible. The ids and the check of links in the backend fit.
