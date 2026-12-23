# Tasks, sequences and async generators

Covers `emit/suspend`, `emit/resume`, `layout/suspended` and `runtime/task.mojo`. The rules of the language are in parts 9 and 15 of the shared compiler. Mojo's own coroutines are not used: their types are private, and `__async` and `__await` are marked unstable.

## 1. The frame

Each body that can wait is a struct, the **frame**, with a function `step`:

    struct Rows(Movable, not Deinitable):
        var state: UInt8          # 0 not started, 255 ended, else the number of a suspension
        var closing: Bool
        var n: UInt32             # inputs and slots that live across a suspension
        var tx: Slot[Tx]
        var item: Slot[String]    # the result, or the item that waits to be taken
        def step(mut self, wake: Wake) raises Failure -> …

- A field is a slot that `live` of `Program` names for some suspension. Every other slot is an ordinary variable of `step`.
- An owner is in a `Slot`, because Mojo cannot follow whether it is filled. For these the plan has to list all ends, also those of automatic values such as a text (S2).
- A frame is an ordinary value. It can be moved while it waits, because no loan of its own inside lives across a suspension. The one exception of part 9 is a loan of a temporary without a name, as in `use(new P(1), await step())`. This loan is not stored. It is made again after the suspension, from the place that it has (S3).

| | `step` gives |
| --- | --- |
| task | `True`: finished, the result is in the frame; `False`: waits |
| sequence | `True`: an item; `False`: the end |
| async sequence | 0 waits, 1 an item, 2 the end |
| all | an error by `raises` |

## 2. The way back

Mojo has no `goto`, so a step begins at the top and skips to its place. The written loops and branches stay. A block that contains the suspension skips what is before it, and a branch that contains it is taken without asking its condition:

    # for (let i = 0; i < n; i += 1) { check(i); yield text(i); }
    while True:
        if resume == 0:
            if not (self.i < self.n): break
            check(self.i)
            self.item.write(text(self.i))
            self.state = 1
            return True
        resume = 0
        self.i += 1

`resume` is 0 again as soon as the place is reached. The other form, one loop over numbered states, was measured with the same generator (P11):

| ns for each round, 200 million rounds | |
| --- | ---: |
| plain loop without a generator | 0.61 to 0.65 |
| iterator written by hand | 0.66 to 0.71 |
| written loops with skipping | 0.74 to 0.92 |
| one loop over states | 1.16 to 1.24 |

The optimizer can still see the loop in the first form. So the shared compiler should give the suspensions of a body and what lives across each, and not a body that is already cut into states (S3).

## 3. Where a frame lies

**In place**, if it is known which function made the task or sequence, and the value is not stored, returned or passed on as a `Task<T>`. That is the usual case: `await load(i)`, `for (const x of numbers(3))`, `for await (const row of rows(3))`, `yield* inner()`, and a local that is awaited later. The frame of the called function is a field in the frame of the caller, or a variable. Nothing is allocated.

**In a block** otherwise, and for a function that awaits itself. A `Task<T>` is then a value with either the finished result in place, or a pointer to the block with a table: step, take, close. A task that finishes in its first part needs no block.

| Five async functions that await each other, ns for all five (P11) | frames in place | one block for each |
| --- | ---: | ---: |
| nobody waits | 1.5 | 7.6 |
| all wait once | 1.4 | 119 |
| all wait once, the frame is moved meanwhile | 4.9 | |

By hand one would write such nested structs, as the futures of Rust are. Frames of calls that are never alive together share one field with the size of the largest.

Whether the function is known follows from `Program`: the slot is filled by exactly one call of a known instance. The shared compiler has the same question for functions already (`verify/suppliers`), and it should answer it here as well (S3).

## 4. Tasks

**A call** of an async function runs the first part at once, up to the first real wait. The call itself cannot fail: an error of the first part is kept in the frame until `await`.

**`await`** steps the inner frame. If it waits, the outer step stores its state and gives `False` as well. So the answer goes up to whoever drives the outermost task.

**Who drives.** `start.mojo`, if `main` is async: it steps the frame of `main`, and while that waits, the thread sleeps. **Going on** always happens on the thread that drives. The language allows a task to go on in another thread; this target does not use that, so frames need no lock and no atomic counts.

**Results from outside.** Only native code can give a result later. The runtime offers it `Pending[T]`, a block that the task and the native code own together. `step` gets a `Wake`, which belongs to the driving thread. If the result is not there, `step` leaves the `Wake` in the `Pending`. The native code stores the result or the error on any thread and rings. The thread wakes and steps the outermost frame again, which leads down to the place that waited.
- If a task is called where nobody drives yet, there is no `Wake`. The first `await` or the driver steps again with one, and only then is it left in the `Pending`. So nothing global is needed, which matters because Mojo has no variables outside of functions.
- 1,000 results from new threads took 21 µs each, including starting and ending the thread (P15).
- Going on costs one step for each level between the outermost task and the one that waited.

**Closing.** `closing` is set and `step` runs once more. It goes to the place, takes the way `closed` of the plan, passes the handlers, runs the finalizers and releases what is there. `CLOSE01` guarantees that it does not wait. A `Pending` that is closed loses its task, and a result that comes later is released by the native side.

## 5. Sequences

Nothing runs before the first `step`. `close` before it releases the inputs in reverse order. An item belongs to the frame until `take`. After an error the state is "ended".

A `Sequence<T>` that is stored or returned as such is a block with a table, as a task is. This costs one block for each sequence and a call through a pointer for each item.

## 6. Async generators and `for await`

An async generator is one frame with both kinds of suspension. The frame lies in the frame of the loop, and `for await` steps it:

    while True:
        found = rows.step(wake)
        if found == 0:                 # waits
            self.state = 1
            return False
        if found == 2: break           # the end
        var row = rows.take()
        …

| State of part 15 | In the frame | Close |
| --- | --- | --- |
| not started | `state` 0 | releases the inputs |
| waits for a task | the number of the `await` | closes the inner frame, then the cleanup of the body |
| item ready, not taken | the number of the `yield`, and a `Bool` says that `item` is filled | releases the item, then the cleanup |
| waits at a `yield` | the same number, `item` is empty | the cleanup |
| ended | 255 | nothing |

- **Items that are ready at once** are a loop in the caller and no call inside a call. 100,000 of them needed no growing stack and no block (P11).
- An item is asked for only by `step`, so the next one is never prepared early, and a second request while one is open cannot be written. `SequenceBusy` can arise only for callers outside of Tsonic. An exported async sequence checks its state and raises it.
- An error while closing goes to the one who closes. The state is "ended" before the cleanup begins.
- Ran with the address checker (P11): the end, items that wait, `break`, an error of a load, close before the start, close at an `await`, close with an item that was not taken, and `step` after the end. In each case the cleanup ran once, or not at all if nothing had started.

## 7. Async methods and arrows

A method is a function whose first input is the receiver. An arrow is a function whose first input is the environment. A lent receiver, capture or input is used only in the first part; it is an input of the function that starts the task and not a field of the frame. `Program` guarantees that nothing after the first `await` needs it. Two tasks of one arrow have two frames, and both read the captures only in their first part.

## 8. Threads

The language starts no thread. A native file or a library does. What crosses was proved by the shared compiler. `Shared` with atomic counts, `Atomic` and `Mutex` work between threads. A task that is given to another thread is driven there: the next step leaves the `Wake` of that thread.
