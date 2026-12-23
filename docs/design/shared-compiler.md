# What this target needs from the shared compiler

The original baseline is `modules-frontend` at `4b9c3671c` in the shared compiler. Later decisions below identify the relevant revisions. “00.7” means section 7 of `lld/00-core-and-program.md` and “14.4” means part 14 section 4. Each answer belongs to the shared compiler before the slice of [work.md](work.md) that consumes it.

| | Subject | Described in | Slice |
| --- | --- | --- | --- |
| S1 | nesting for a target that reads when the operation runs | 00.7 | 1 |
| S2 | what is filled at each way out | 00.7 | 6 |
| S3 | loans and suspensions as data | 00.7 | 2, 5, 6 |
| S4 | whether an environment outlives its function | 00.7 | 5 |
| S5 | what a closed type contains; whether a `Shared` reaches another thread | 00.7 | 2, 5 |
| S6 | code that is the same in every backend | 00.7 | 1 |
| S7 | the fact `copies` | 14.4 | 7 |
| S8 | start and end of a program | 00.7 | 1 |
| S9 | release of deep structures | open, for Jeswin | 3 |
| S10 | native code that gives a result later | open: `protocol` in 14.7 has no values yet | 6 |
| S11 | rules for `trim`, `upper`, `lower` | part 18, section 2 | 4 |
| S12 | No caller loan crosses a suspension. Tasks and both sequence types stay on their owner thread. | Part 9 section 6 at `3be97f557` | 6 |
| S13 | Explicit copy available for an individual closed type | Part 0 section 7 at `b7fd776ba` | 2, 3 |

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

**S9.** `@reference class Node { left: Node | null; right: Node | null; }` with a hook and a million nodes: one release inside another ends the native stack, and the program can catch no error. Proposal for the language: the releases that the compiler generates need a bounded native stack for every shape, also for trees with work after each child. The order and "released exactly once" stay as they are, and so does the rule for errors: a new one takes the place of the old one, so the last one goes on. The list of pending work is on the heap and may grow with the depth. This promises nothing about recursion that the program writes, also not in a hook. The list costs no time compared with calls: 23 to 26 ns against 24 ns for each node (P19).

**S10.** Proposed as the first value of `protocol`, `"settled by native code"`:
1. The result or an error is given once, on any thread. Either side can end first.
2. Another thread can give only a value that may change its thread, or a sign without a value. A result that is bound to the thread of the owner is made, used and released there, never on the thread of the producer.
3. The program continues, closes and releases on the thread where execution started, as required by part 9 section 6.
4. Close ends the wait. An operation still running after close may keep no input loan. If the outcome requires owner-thread disposal, retain the loop until the delivery or confirmed cancellation. Otherwise the native protocol must authorize disposal after loop shutdown.

**S11.** `lower` of Mojo gives `ασ` for `ΑΣ`, and `strip` leaves white space outside ASCII (P4). The runtime has its own tables. They should be generated from one list in the shared compiler, so that the version of Unicode is the same for every target.

**S12.** The frame of a task outlives the call that made it:

    async function show(view: owned<View>): Task<void> { await tick(); print(view.text); }

`View` contains a `borrow<string>`. The caller could release the text while `show` waits. A function that consumes `view` before its first `await` stays valid: the first part runs inside the call, and `view` is no field of the frame.

**S13.** At `Copy` the source may have a union type which still
includes a member that the program has already ruled out. Ask
`program.copies(arm)` for each closed member of that used union.
An explicit copy can exist without an implicit copy. A type interned
during an abandoned attempt may have no layout. Calling the method
on such an aggregate is an error. Update the shared compiler pin
before using this method. [Values](values.md) specifies how to
implement a permitted operation.

## Details that the shared design has taken over

| | In 00.7 now |
| --- | --- |
| nesting | A conversion that changes nothing and a call that returns a loan are reads of the place. A move and a release of the root change it. |
| who can start a task | also for the body of each arrow, with every release in it. A call or a release through a function type or an interface counts as yes. So every function value and every slot of an interface takes the loop, and no question about types is needed. |
| what lives across a suspension | also the slots in the place of a loan that is made again, such as an index |
| types that contain themselves | the group, and the field through which it does |
| `Shared` | a `Weak` counts as an owner |

Part 14, section 4, says for Mojo that `requires` is `nothing` only with written rules or for the functions in the list of this target.

## What fits and needs no change

`exits`, `replaced`, `continuations`, `flags` and `cleanup` are complete for a target that writes the releases itself and lets Mojo check them. `fails` and `completes` decide about `raises`. The three ways of a loop to go on, and the step of a sequence with three results, map to Mojo directly. `Join` becomes one function of the runtime that measures all parts first, and `Find` one search in our map. The ids and the check of links fit.
