# What this target needs from the shared compiler

The answers are described in the shared design on the branch `modules-frontend` of tsonic (commit b3d7d9966). "00.7" is `lld/00-core-and-program.md`, section 7, "Answers that several backends need"; "14.4" is part 14, section 4. This file has the reason and an example for each, and what is missing there. `Program` gives each answer before the slice of [work.md](work.md) that needs it. The backend does not compute it itself.

| | Subject | Described in | Slice | Missing (section "Missing") |
| --- | --- | --- | --- | --- |
| S1 | nesting for a target that reads when the operation runs | 00.7 | 1 | M1 |
| S2 | what is filled at each way out | 00.7 | 6 | |
| S3 | loans and suspensions as data | 00.7 | 2, 5, 6 | M2, M3 |
| S4 | whether an environment outlives its function | 00.7 | 5 | |
| S5 | what a closed type contains; whether a `Shared` reaches another thread | 00.7 | 2, 5 | M4, M5 |
| S6 | code that is the same in every backend | 00.7 | 1 | |
| S7 | the fact `copies` | 14.4 | 7 | |
| S8 | start and end of a program | 00.7 | 1 | |
| S9 | release of deep structures | open, for Jeswin | 3 | |
| S10 | native code that gives a result later | open: `protocol` in 14.7 has no values yet | 6 | |
| S11 | rules for `trim`, `upper`, `lower` | part 18, section 2 | 4 | |
| S12 | no loan of the caller crosses a suspension | part 9, section 6 | 6 | |

## Reasons and examples

**S1.** Mojo passes a variable by reference and reads it when the function or operator runs. `return a + bump(a)` with `bump(x: mut<int32>)` has to give 2 and gives 12. The same happens to a parent, `o.inner.value + replace(o)`, and to a place that another loan reaches, `a[0] + set(p)` (P3).

**S2.** For a `string` in a local variable Mojo frees the text. In the frame of a task it does not know whether the field is filled:

    function* pages(n: owned<int32>): Sequence<string> {
        const title = heading(n);            // a long text
        for (let i: int32 = 0; i < n; i += 1) yield title + show(i);
    }

If the loop over `pages(3)` is left by `break`, `title` is in the frame. A plan that lists only releases with a duty does not name it.

**S3.** Five uses:
- Who made a task or sequence: `for (const x of numbers(3))` can have the frame of `numbers` in place, without a block and without a call through a pointer.
- Who can start a task: Mojo has no variables outside of functions, so the loop is a hidden input of each such function.
- Functions that wait and contain themselves: one frame of each circle gets a block.
- A loan of a temporary in `use(new P(1), await step())` is made again after the `await`.
- Loan flow: Mojo checks nothing about loans with a wildcard origin. The backend checks its finished output with the rules G1 to G7 ([values.md](values.md), section 3), and needs the sources, the uses and the proofs of separate loans for that.

A body that is cut into states is not needed. Keeping the written loops was up to 1.6 times faster (P11).

**S4.** `rows.each((row) => { total += row.size; })` needs no block, `return () => count` does. Both are a `ClosureBuild` whose value goes into an input or a slot.

**S5.** A struct of Mojo needs one origin parameter for loans for reading and one for loans for change, exactly if it contains them. An atomic count costs 3.3 ns for each copy of a `Shared` (P10); without the answer all counts are atomic. A copy of bits needs no question: a `Copy` in core is the permission, and whether the form in Mojo owns storage is known here.

**S6.** `layout/bodies`, `layout/order`, `emit/outline`, `emit/exits`, `emit/releases`, `emit/cases`, `selection/reach`, `selection/operands` and `selection/exports` of tsonic-js.

**S7.** `struct Options(Copyable)` of a library: the trait does not say whether the copy is independent. The reader answers `no`. `yes` comes only from written rules of the package. `ArcPointer`, whose copy is a second name for the same object, is not `copies`.

**S9.** `@reference class Node { left: Node | null; right: Node | null; }` with a hook and a million nodes: one release inside another ends the native stack, and the program can catch no error. Proposal for the language: the releases that the compiler generates need a bounded native stack for every shape, also for trees with work after each child. The order, the first error and "released exactly once" stay as they are. The list of pending work is on the heap and may grow with the depth. This promises nothing about recursion that the program writes, also not in a hook. The list costs no time compared with calls: 22 ns against 23 ns for each node (P19).

**S10.** Proposed as the first value of `protocol`, `"settled by native code"`:
1. The result or an error is given once, on any thread. Either side can end first.
2. Another thread can give only a value that may change its thread, or a sign without a value. A result that is bound to the thread of the owner is made, used and released there, never on the thread of the producer.
3. The program goes on, closes and releases on the thread on which the task was started. Whether the language says that tasks are bound to their thread is open, for Jeswin. Until then this target refuses to give a task to another thread.
4. After a close, a late result is released, by the thread of the owner if it is still there. Closing stops the waiting and not the producer, so a producer that goes on after the call can use no input that is lent.

**S11.** `lower` of Mojo gives `ασ` for `ΑΣ`, and `strip` leaves white space outside ASCII (P4). The runtime has its own tables. They should be generated from one list in the shared compiler, so that the version of Unicode is the same for every target.

**S12.** The frame of a task outlives the call that made it:

    async function show(view: owned<View>): Task<void> { await tick(); print(view.text); }

`View` contains a `borrow<string>`. The caller could release the text while `show` waits. A function that consumes `view` before its first `await` stays valid: the first part runs inside the call, and `view` is no field of the frame.

## Missing

| | In 00.7 | What this target needs |
| --- | --- | --- |
| M1 | "A read is nested only if nothing until the use can change its root, an index, a loan on its path or a parent." | One more sentence on what counts as a read of a place. In Mojo a `Convert` that changes nothing and a `Call` whose result is a loan are still places, so `same(x)[] + bump(x)` is read late. A move or a release of the root counts as a change. |
| M2 | "Which functions can start a task? Yes or no for each instance, with its hooks and what it calls." | The same for the bodies of closures. And what counts for a call through a function value or an interface: caller and callee have to agree on the hidden input without knowing each other. Proposal: such a call, and such a release, counts as yes, and every function value and every slot of an interface takes the loop. Then no question about types is needed. |
| M3 | "for a loan of a temporary the place from which it is made again" | The slots in this place, such as an evaluated index, are part of `live`. Otherwise the frame does not keep them. |
| M4 | "What does a closed type contain? … itself" | The group, as for functions that wait: which types contain each other. A type that contains itself can have a field whose type contains itself without leading back. Only parts that lead back need the list of pending work. |
| M5 | "Can an owner of this `Shared` reach another thread?" | A `Weak` counts as an owner here, because it changes a count in the same block. |

Part 14, section 4, has a table of guarantees with the row "Mojo: The same with origins", which refers to "Safe functions need nothing" for Rust. That is not true for Mojo: it does not mark unsafe functions ([libraries.md](libraries.md), section 5). The row should say that `requires` comes from a list of the target for the pinned version of Mojo's own library, or from written rules, and that a loan escapes only where its origin stands.

`declareMember`, a function that states a category, and the facts `copies` and `protocol` are described in part 14 and not yet in the interface. Slice 7 needs the first three.

## What fits and needs no change

`exits`, `replaced`, `continuations`, `flags` and `cleanup` are complete for a target that writes the releases itself and lets Mojo check them. `fails` and `completes` decide about `raises`. The three ways of a loop to go on, and the step of a sequence with three results, map to Mojo directly. `Join` becomes one function of the runtime that measures all parts first, and `Find` one search in our map. The ids and the check of links fit.
