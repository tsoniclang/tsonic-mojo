# Tasks, sequences and async generators

Covers `emit/suspend`, `emit/resume`, `layout/suspended` and the files `loop.mojo` and `task.mojo` of the runtime. The rules of the language are in parts 9 and 15 of the shared compiler. Mojo's own coroutines are not used: their types are private, and `__async` and `__await` are marked unstable.

## 1. The frame

Each body that can wait is a struct, the **frame**, with a function `step`:

    struct Rows(Movable, not Deinitable):
        var state: UInt8          # 0 not started, 255 ended, else the number of a suspension
        var closing: Bool
        var n: UInt32             # inputs and slots that live across a suspension
        var tx: Slot[Tx]
        var item: Slot[String]    # the result, or the item that waits to be taken
        def step(mut self, mut loop: Loop) raises Failure -> …

- A field is a slot that `live` of `Program` names for some suspension. Every other slot is an ordinary variable of `step`.
- An owner is in a `Slot`, because Mojo cannot follow whether it is filled. For these the plan has to list all ends, also those of automatic values such as a text (S2).
- The frame of a `Sequence` is an ordinary value and can be moved between two steps. The frame of an async body is made at the place where it stays (section 3) and does not move.
- No loan is stored in a frame. The one loan that may live across an `await` is that of a temporary without a name, as in `use(new P(1), await step())` (part 9, section 5). The frame keeps the temporary and every projection that was evaluated, such as an index. After the suspension the loan is made again from these. A call that computed the index does not run again. Tried with a frame that was moved in between (P18).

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

The optimizer can still see the loop in the first form. So this backend needs the suspensions of a body and what lives across each, and not a body that is already cut into states (S3).

## 3. Where a frame lies

A task makes progress without being awaited. In this example A must go on although `main` waits for B:

    const a = signalAfterTimer(event);       // awaits a timer, then signals
    await waitFor(event);                    // B
    await move(a);

If only the chain that is awaited were stepped, A would never signal. So there are two places, and the choice must not be visible.

**A task of its own**, in general. The frame is made in a block and registered with the loop of its owner (section 4). It goes on when what it waits for is there, whoever has the `Task` meanwhile. The `Task<T>` is a small value with the token of the task and the pointer to the block. It can be moved, returned and stored; the block stays where it is.

**In the frame of the caller**, if nobody can tell the difference. All of this must hold:
1. The function that made the task is known: exactly one call of a known instance fills the slot.
2. The `Task` is only awaited or closed by this body. It is not passed on, stored or returned.
3. It does not live across another suspension than its own `await`. So whenever it waits, its caller waits for it, and there is no moment in which it could go on alone.
4. The functions do not await each other in a circle. The frames would contain themselves. `layout/box` looks for circles over frames as it does for classes, and one call of each circle gets a block.

`await load(i)` fulfils this, and so does a task in a local that is awaited before anything else is. `a` in the example does not, because of rule 3.

**Async sequences** run only when they are asked. So a known one lies in the frame of its loop, also across other suspensions of the body. A task that is started inside of it follows the rules above.

**Sequences** lie in place if they are known, else in a block with a table: step, take, close.

Frames in one frame that are never alive together share a field with the size of the largest.

## 4. The loop

Each thread that runs async code has one `Loop`. `start.mojo` makes it, starts `main` and runs the loop until `main` has ended. When nothing can go on, the thread sleeps.

    struct Loop:   places: slot -> { turn, frame, step }     the registered tasks
                   ready:  tokens in the order in which they became ready
                   inbox:  what other threads send
    struct Token:  slot, turn

- **A token** names one wait of one registered task. It is not an address. `turn` of the slot goes up when a wait begins, when its outcome is delivered, and when the task ends or is closed. A token is good only while its `turn` is the one of the slot. So a wait gets exactly one outcome. A second wake for it, a wake for an earlier wait of the same live task, and a wake after a close find another number and do nothing, also if the slot has a new task by then (P22). The entry in `ready` has the number after the delivery, so a close makes it stale as well.
- **One step for each outcome.** `frame` and `step` in the place lead to the innermost frame that waits. If it ends, they are set to the frame around it. So going on does not begin at the outermost frame each time.
- **Order.** An outcome is delivered through `ready`, also if it is there already, as on JavaScript today. Code after a call of an async function therefore runs before what follows the first `await` inside of it. One function, `Loop.next`, decides this. If the language chooses to go on at once, only this function changes.
- **Loops do not grow.** One step ends before the next begins. A million ready awaits in one body kept the queue at one entry (P17).
- **The loop is an input.** Mojo has no variables outside of functions. A function that can start a task gets the loop as a hidden first input. `Program` says which functions these are (S3). Every function value and every slot of an interface takes the loop, because a caller does not know what is behind it.

**Closing** has two passes.

1. **From the outer frame to the inner one: nothing is delivered any more.** `closing` is set in each frame, and `turn` of each registered task on the way goes up. No code of the program runs in this pass. After it, no outcome can reach a frame that is about to go away, whatever the cleanup does.
2. **From the inner frame to the outer one: the cleanup.** A frame first really closes what it waits for, with all of its cleanup, and only then runs its own (part 15, section 3). An item that is ready and not taken is released before the cleanup of its generator. The cleanup is the way `closed` of the plan: it passes the handlers around the suspension, runs the finalizers and releases what is there. `CLOSE01` guarantees that it does not wait.

- A request that is open while a sequence closes gets the end, and no item.
- An error of the inner frame is on its way while the outer one cleans up. The last one goes to whoever closed.
- A chain of tasks in which each one has the next is walked with the list of pending work of [values.md](values.md), section 2, so its length does not matter for the stack.

**Results from other threads.** Only native code can give a result later. It gets a `Sender[T]` with a token and a share of the inbox, which is a block of its own that lives as long as the loop or a sender.

| | The sender | The owner of the loop |
| --- | --- | --- |
| a result that may change thread | puts it into the inbox and rings | takes it out. The token is good: it goes into the frame, and the task is ready. The token is stale: it is released here. |
| the loop is gone | releases it only if the protocol permits sender disposal. Otherwise the loop must remain until delivery or confirmed cancellation. | |
| a result that is bound to the thread of the owner | never has it. It sends only the token. | the value stays with the owner from the beginning, in the `Pending` of the task. It is used or released here. |

**The end of a loop and a sender decide once.** The inbox has one lock. A sender asks under this lock whether the inbox is open, and puts its result in, in the same step. From then on the loop owns the result. The end of the loop marks the inbox closed and takes everything out, also in one step. The results are released after the lock is given back, because a release can run code of the program. So each result has exactly one owner at every moment.

So a value that is bound to a thread is never released on the thread of a sender. A result that can be taken only once is taken here even after a close, and then released.

**Tried** (P17): the example above; and 20,000 rounds in which a task is closed while another thread sends its item. The four outcomes all occurred: taken, closed with the wake already in the queue, item came late, loop was gone. The slot was used again at once and never got a wrong wake. Every item was released exactly once, also under the address checker and the thread checker.

| Five async functions that await each other, ns for all five (P17) | |
| --- | ---: |
| five tasks of their own, through the queue | 176 to 194 |
| one frame, through the queue, from the outermost frame each time | 206 to 223 |
| **one frame, through the queue, one step for each outcome** | **50** |
| one frame, going on at once | 25 to 44 |

Each number contains registering the outermost task and running the loop. The steps alone take 1.4 to 1.5 ns (P11).

## 5. Sequences

Nothing runs before the first `step`. `close` before it releases the inputs in reverse order. An item belongs to the frame until `take`. After an error the state is "ended".

A `Sequence<T>` that is stored or returned as such is a block with a table, as a task is. This costs one block for each sequence and a call through a pointer for each item.

## 6. Async generators and `for await`

An async generator is one frame with both kinds of suspension. The frame lies in the frame of the loop, and `for await` steps it:

    while True:
        found = rows.step(loop)
        if found == 0:                 # waits
            self.state = 1
            return False
        if found == 2: break           # the end
        var row = rows.take()
        …

| State of part 15 | In the frame | Close |
| --- | --- | --- |
| not started | `state` 0 | releases the inputs |
| waits for a task | the number of the `await` | closes the inner frame completely, then the cleanup of the body. An open request gets the end. |
| item ready, not taken | the number of the `yield`, and a `Bool` says that `item` is filled | releases the item, then the cleanup |
| waits at a `yield` | the same number, `item` is empty | the cleanup |
| ended | 255 | nothing |

- **Items that are ready at once** are a loop in the caller and no call inside a call. 100,000 of them needed no growing stack and no block (P11).
- An item is asked for only by `step`, so the next one is never prepared early, and a second request while one is open cannot be written. `SequenceBusy` can arise only for callers outside of Tsonic. An exported async sequence checks its state and raises it.
- An error while closing goes to the one who closes. The state is "ended" before the cleanup begins.
- Ran with the address checker (P11): the end, items that wait, `break`, an error of a load, close before the start, close at an `await`, close with an item that was not taken, and `step` after the end. In each case the cleanup ran once, or not at all if nothing had started.

## 7. Async methods and arrows

A method is a function whose first input is the receiver. An arrow is a function whose first input is the environment. A lent receiver, capture or input is used only in the first part, which runs inside the call; it is an input of the function that starts the task and not a field of the frame. `Program` guarantees that nothing after the first `await` needs it. Two tasks of one arrow have two frames, and both read the captures only in their first part.

## 8. Threads

The language starts no thread. A native file or a library does. `Shared`, `Atomic` and `Mutex` work between threads.

**Owner thread.** The shared compiler decides transfer permissions
under part 9 section 6 at `3be97f557`. The earlier backend pin predates
that contract. Consume the new checked program before the task slice.
There is no Mojo-specific second check of captures or aggregates.

The shared compiler rejects transfer of `Task`, `Sequence` and
`AsyncSequence` even for a `Sendable` result or item. Check this in
direct uses, a record field and a captured value. To run work on
another thread, transfer the inputs and start a new task there.

The loop that starts a task owns the frame until the final release.
Resume, close, take an item and release a result on that thread, including
both kinds of sequence. A caller of an exported async entry needs a
supported loop on its own thread. Fail before the first user action
if none is installed or if its dispatcher can switch threads. Give an
error identifying the required loop. Keep one loop per thread for the
full lifetime of the work. Process ready entries in arrival order.

A foreign producer may send only a token or a payload with a transferable
native contract. Never expose a frame pointer to it. Construct any
thread-bound value or error on the owner. Keep registration and close
under the inbox lock of section 4. Winning delivery gives the payload
to the loop, even if the frame closes before dispatch. Winning close
invalidates that turn and makes a later delivery cleanup-only. A token
for that turn can never resume a replacement frame.

**Proofs.** Record the thread of entry, each step, close and release for
a task, a generator and an async generator. Include two independent
loops, a callback on a worker and both orders of close and delivery.
Use an owned value that cannot change threads across a wait. Reject a
missing or incompatible host loop before user code. Exercise stale
tokens after slot reuse. The owner must release a late outcome exactly
once when its protocol requires disposal there.

**No loan of the caller crosses a suspension** (part 9, section 6). The frames rely on this rule. It covers an owned input, a capture, an interface value and a value that only a release uses, also if the `await` has its result already, and it does not depend on `Sendable`. A value that ends before the first suspension is not concerned: `f(view: owned<View>)` that consumes `view` before its first `await` is valid, and `view` is a variable of the first part and no field of the frame. A generator accepts no loan as an input at all (ORIGIN02), because nothing of it runs in the call.

## 9. An entry that waits

Planned for slice 6. The language rule is part 15 §2 of the shared
compiler. `project/emission.ts` reads the published result of the instance
named by `program.main`. Use the resolved type, since both an async body
with a void result slot and a plain function can give a task. A library has
no start file.

### Generated start file

Extend `project/start.ts` to take
`startModule(files: mut<RuntimeFiles>, module: string, name: string, fails: boolean, waits: boolean): MojoFile`.
The new input says whether to consume a task. The hidden loop argument of
the selected function follows section 4 even for a void entry. Keep the
options check and generate the body through the ordinary tree and printer.
A task may fail after a successful call. Protect the whole call and wait
when `fails || waits`.

At a void entry, each task must be awaited by another task or closed
before the call returns. Run the loop only if a library has registered
work. Both forms drain owner-only cleanup before detaching the loop.

The order for a task entry is shown below. The owner first creates the
loop so even an immediate call can register work.

    create loop
    try
        entry = program(loop)
        loop.run(entry^)
    on failure
        retain the failure
    retire waits, drain owner-only cleanup, then close and release remaining values
    report the last failure, if any

`Loop.run` in `src/runtime/loop.mojo` takes the result-free task by
move, steps the ordinary queue and consumes its outcome exactly once.
`src/runtime/task.mojo` owns the frame and the closing protocol of
section 4. If the call itself raises, there is no entry handle to close.
Call `report` only after cleanup because it exits the process. A failure
after suspension must give the same text, source position and status as
an uncaught synchronous failure at the same place.

### When the loop can sleep

The inbox lock of section 4 also guards a set of live registrations keyed
by the token of the wait. Register before a timer or native sender can
escape. A copy of a sender shares the registration. The first delivery
removes it and enqueues its outcome in the same critical section. Closing
the wait or losing the last sender withdraws the registration once. Both
delivery and withdrawal wake the owner. A pending frame or a sender for
an old turn cannot by itself keep the loop alive.

When the entry is incomplete, run available steps, then inspect the
inbox and live registrations under the lock. Recheck after every wake.
If a registration remains, sleep without a time limit using a wait that
releases the lock atomically. If no work or delivery remains and no
producer can wake the loop, report a stalled entry through the normal
failure path.

Keep an independent count of pending owner-only disposal obligations.
Closing a frame withdraws its source of progress immediately. Before
shutting the inbox, drain any owner-only deliveries until consumed
or cancellation is acknowledged. A closed frame remains closed.
Then detach the remaining registrations and close the inbox under
the lock. Release values outside the lock according to section 4.
A late result may be disposed of by the sender only if the protocol
authorizes it.

### Proofs

Compile and run a void entry, an async entry and an ordinary function
returning a task. Count the calls and releases. Cover immediate completion,
throw before returning, delayed failure, failure during close, a timer that
wakes an idle loop, withdrawal of the last sender and a cycle without a
producer. Repeat the P22 races with the entry waiting, including a second
sender, a late delivery and reuse of the same slot. Verify exactly one
outcome or close and no stale wake under the address and thread checkers.
