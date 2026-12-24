# 5. Tasks, sequences and threads

How a body that waits becomes a struct with a step, and what runs it. The rules of the language are in [part 9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md) and [part 15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md) of the specification.

The coroutines of Mojo are not used. Their types are private since 1.1.0, and the release notes of 1.2.0 mark `__async` and `__await` as unstable. So the form is one that is written by hand in Mojo: a struct with a state.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/suspended` | for each slot with a task or a sequence whether its frame lies in place or in a block | the steps |
| `emit/suspend` | the frame: its fields, the function `step`, a wait, the step of a loop over a sequence | |
| `emit/resume` | the way back to a point of suspension | |
| `emit/closing` | closing a frame at each of its states | when somebody closes |
| `runtime/loop` | the loop of a thread: tokens, the inbox, descriptors, times, what it keeps | |
| `runtime/pool` | the threads for `loop.work` | |
| `runtime/task` | a task in a block; `Pending`, `Sender` and `Work` for native code | |
| `runtime/sequence` | a sequence in a block with its table | |
| `project/start` | the start of the program | |

## 2. The frame

Each body that can wait is a struct, the **frame**, with a function `step`:

    struct Rows(Movable, not Deinitable):
        var state: UInt8          # 0 not started, 255 ended, else the number of a suspension
        var closing: Bool
        var n: UInt32             # inputs and slots that live across a suspension
        var tx: MaybeUninit[Tx]
        var item: MaybeUninit[String]    # the result, or the item that waits to be taken
        def step(mut self, mut loop: Loop) raises Failure -> …

- A field is a slot that `live` of `Program` names for some suspension, a flag that is read later, or the sequence of a loop. Every other slot is an ordinary variable of `step`.
- An owner is in `MaybeUninit`, because Mojo cannot follow whether it is filled. The plan lists all of its ends, also those of an owner without a hook, which it marks `plain`.
- A value that is copied by itself, such as a text or a record of texts, has no end in the plan, because nobody can see it. Its field is valid from the beginning and empty at first: `String()`, or an `Optional`. Mojo releases it with the frame.
- The frame of a `Sequence` is an ordinary value and can be moved between two steps. The frame of an async body is made at the place where it stays ([section 3](#3-where-a-frame-lies)) and does not move.
- **No loan of the caller crosses a suspension** ([part 9, section 6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md#6-threads)). The one loan that may live across an `await` is that of a temporary without a name, as in `use(new P(1), await step())`. The frame keeps the temporary and every projection that was evaluated, such as an index. After the suspension the loan is made again from these. A call that computed the index does not run again. This ran with a frame that was moved in between (P18).
- **A loop that waits.** The loan of a loop, and a name that is a part of its item, may live across a suspension if the body owns the source. `live` names the slots of the place, such as the source and the index. The frame keeps them, and the loan is made again from them after the suspension.
- **Inputs that are copied.** An async body copies an input of a type that is copied by itself into a slot of its own before anything else runs. This is in core, and the slot is a field like every other.
- **Methods and arrows.** The receiver or the environment is an input of the first part, which runs inside the call. It is no field of the frame. Two tasks of one arrow have two frames, and both read the captures only in their first part.

| | `step` gives |
| --- | --- |
| task | `True`: finished, the result is in the frame; `False`: waits |
| sequence | `True`: an item; `False`: the end |
| async sequence | 0 waits, 1 an item, 2 the end |
| all | an error by `raises` |

**The way back.** Mojo has no `goto`, so a step begins at the top and skips to its place. The written loops and branches stay. A block that contains the suspension skips what is before it, and a branch that contains it is taken without asking its condition:

    # for (let i = 0; i < n; i += 1) { check(i); yield text(i); }
    while True:
        if resume == 0:
            if not (self.i < self.n): break
            check(self.i)
            self.item.unsafe_write(text(self.i))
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

The optimizer can still see the loop in the first form. So this backend needs the suspensions of a body and what lives across each, and not a body that is already cut into states.

## 3. Where a frame lies

A task makes progress without being awaited. In this example A must go on although `main` waits for B:

    const a = signalAfterTimer(event);       // awaits a timer, then signals
    await waitFor(event);                    // B
    await move(a);

If only the chain that is awaited were stepped, A would never signal. So there are two places, and the choice must not be visible.

**A task of its own**, in general. The frame is made in a block. The `Task<T>` is a small value with the pointer to the block. It can be moved, returned and stored; the block stays where it is. What the task waits for knows the task, and not the one who has the `Task`.

**In the frame of the caller**, if nobody can tell the difference. All of this must hold:

1. The function that made the task is known: exactly one call of a known instance fills the slot.
2. The `Task` is only awaited or closed by this body. It is not passed on, stored or returned.
3. It does not live across another suspension than its own `await`. So whenever it waits, its caller waits for it, and there is no moment in which it could go on alone.
4. The functions do not await each other in a circle. The frames would contain themselves. `layout/box` looks for circles over frames as it does for classes, and one call of each circle gets a block.

`await load(i)` fulfils this, and so does a task in a local that is awaited before anything else is. `a` in the example does not, because of rule 3.

**Sequences** lie in place if they are known, else in a block with a table: step, take, close. This costs one block for each sequence and a call through a pointer for each item. An **async sequence** runs only when it is asked, so a known one lies in the frame of its loop, also across other suspensions of the body. A task that is started inside of it follows the rules above.

Frames in one frame that are never alive together share a field with the size of the largest.

## 4. Await

A task that has ended does not wait: the body goes on at once.

- **Calling an async function** runs its first part inside the call, up to its first real wait. If it ends there, the frame has the result.
- **`await`** first looks whether the task has ended. If it has, the result or the error is taken and the body goes on in the same step, without the loop and without an entry. A loop with a million `await` of ended tasks is a loop.
- **If it has not ended**, `step` stores its state, notes in the task who waits for it, and returns `False` up to the loop.
- **A task that ends** makes the one that waits for it go on, on the same thread and without an entry in the queue. The loop does this and not the task: `step` returns, and the loop then steps the one that waits. So a chain of tasks that end after each other needs no growing stack.

The specification does not say which of two tasks that are both ready goes on first. A program must not rely on the order that follows from this section.

| Five async functions that await each other, ns for all five (P17) | |
| --- | ---: |
| **one frame, going on at once** | **25 to 44** |
| one frame, each result through a queue, one step for each outcome | 50 |
| one frame, each result through a queue, from the outermost frame each time | 206 to 223 |
| five tasks of their own, each result through a queue | 176 to 194 |

Each number contains one run of the loop. The steps alone take 1.4 to 1.5 ns (P11). Five tasks of their own that go on at once were not measured with a loop.

**A real wait** always ends outside of the program: a timer, another thread, a library. Its outcome is the only thing that comes through the queue.

## 5. The loop of a thread

Each thread that runs async code has one `Loop`. When nothing can go on, the thread sleeps.

    struct Loop:   places: slot -> { turn, frame, step }     the tasks that wait for something outside
                   inbox:  outcomes in the order in which they arrive, with one lock
                   times:  a heap of the times that are waited for
                   kept:   constants and states of libraries, made at their first use
    struct Token:  slot, turn

- **An entry** in the inbox is a token with a result, an error, or only a sign. The loop takes all entries out in one step of the lock, and handles them in the order in which they arrived.
- **A token** names one wait of one task. It is not an address. `turn` of the slot goes up when a wait begins, when its outcome is delivered, and when the task ends or is closed. A token is good only while its `turn` is the one of the slot. So a wait gets exactly one outcome. A second wake for it, a wake for an earlier wait of the same live task, and a wake after a close find another number and do nothing, also if the slot has a new task by then (P22).
- **`step` is a number.** Mojo refuses the address of a function in a circle of functions ([part 4](04-functions.md#6-function-values)). So `emit/dispatch` writes one function that steps the frame with a number, and `start.mojo` gives it to the loop. The program itself never uses an address of a function.
- **One step for each outcome.** `frame` and `step` in the place lead to the innermost frame that waits. If it ends, they are set to the frame around it, or to the task that waits for this one. So going on does not begin at the outermost frame each time. The frame around it then asks again, as with `rows.step(loop)` in [section 8](#8-async-sequences). If the inner frame has an answer that nobody has taken, which is an item, the end or an error, its `step` gives this answer and does not go on to the next one.
- **A sender on the same thread**, such as a library that calls back during a call, puts its entry into the inbox like every other. No task goes on inside a call of the program.
- **The loop is an input.** Mojo has no variables outside of functions. A function gets the loop as a hidden first input if it can start a task, also in a release, or if it reaches a constant that the loop keeps ([part 2](02-values.md#11-constants)), both also through what it calls. `Program` says which functions these are. The function that calls a function value or an interface value has it if one of its branches needs it ([part 4](04-functions.md#6-function-values)).
- **An exported function** that needs the loop has it as a visible first input: `def load(mut loop: Loop, name: String)`. Code of Mojo makes a `Loop` for its thread and passes it. So such a function cannot be called without one.
- **Sleeping** is in [section 9](#9-results-from-other-threads). A sender writes to the `eventfd` after its entry is in the inbox, so a wake before the sleep is not lost. The lock of the inbox is `pthread_mutex_t`. Mojo's library has none.
- **What several threads change** is reached only through a raw address, and never lies in a struct that a function gets as `mut`. For Mojo `mut self` says that nobody else touches these bytes: at `-O1` a call of `next(mut self)` got all 72 bytes of the pool by value and wrote them back at its end, with an owner count and a lock that other threads had changed in between. So a lock and a condition have a block of their own, and the state that a lock protects is a struct beside the counts.

**When the loop may sleep.** The loop counts what it waits for: descriptors, times and senders. Each is counted before the call that began it returns, and it ends once: by its outcome or by the close of its wait. A sender cannot be lost, because one that goes away gives an error. If a task is left and nothing is counted, nothing can bring the outcome, and the loop reports it as an error of the program ([section 11](#11-an-entry-that-waits)).

**The end.** The loop closes the inbox and takes everything out, in one step. The values are released after the lock is given back, because a release can run code of the program. Then the states of the libraries are released, the last one first, and the constants after them.

## 6. Closing

Closing has two passes.

1. **From the outer frame to the inner one: nothing is delivered any more.** `closing` is set in each frame, and `turn` of each task on the way goes up. No code of the program runs in this pass. After it, no outcome can reach a frame that is about to go away, whatever the cleanup does.
2. **From the inner frame to the outer one: the cleanup.** A frame first closes what it waits for, with all of its cleanup, and only then runs its own. An item that is ready and not taken is released before the cleanup of its generator.

- The cleanup is the way `closed` of the plan: it passes the handlers around the suspension, runs the finalizers and releases what is there, also owners without a hook, because Mojo does not follow the frame. CLOSE01 of the shared compiler guarantees that it does not wait.
- A request that is open while a sequence closes gets the end, and no item.
- An error of the inner frame is on its way while the outer one cleans up. The last one goes to whoever closed.
- A chain of tasks in which each one has the next closes by nested calls, because each close runs a body. This is the exception to the rule for [deep structures](03-loans-and-releases.md#9-deep-structures): at a great depth the native stack ends, and with it the program, as in every recursion that is too deep. Such a chain arises only if a program puts each task into the next one, as in `t = link(move(t))`. One that comes from calls was made with the same depth of stack.

| State | In the frame | Close |
| --- | --- | --- |
| not started | `state` 0 | releases the inputs in reverse order |
| waits for a task | the number of the `await` | closes the inner frame completely, then the cleanup of the body. An open request gets the end. |
| item ready, not taken | the number of the `yield`, and a `Bool` says that `item` is filled | releases the item, then the cleanup |
| waits at a `yield` | the same number, `item` is empty | the cleanup |
| ended | 255 | nothing |

Ran with the address checker (P11): the end, items that wait, `break`, an error of a load, close before the start, close at an `await`, close with an item that was not taken, and `step` after the end. In each case the cleanup ran once, or not at all if nothing had started.

## 7. Sequences

- Nothing runs before the first `step`. `close` before it releases the inputs in reverse order.
- An item belongs to the frame until `take`. After an error the state is "ended".
- **`yield*`** is a loop over the inner sequence in the generator that passes each item on by a move. The inner sequence lies in the frame of the outer one.
- The loop that asks for the items is in [part 4](04-functions.md#9-loops-over-values).

## 8. Async sequences

An async generator (`asyncSequenceForm`) is one frame with both kinds of suspension. Its step is an `Advance` with `waits`. The frame lies in the frame of the loop, and `for await` steps it:

    while True:
        found = rows.step(loop)
        if found == 0:                 # waits
            self.state = 1
            return False
        if found == 2: break           # the end
        var row = rows.take()
        …

- **Items that are ready at once** are a loop in the caller and no call inside a call. 100,000 of them needed no growing stack and no block (P11).
- An item is asked for only by `step`, so the next one is never prepared early, and a second request while one is open cannot be written. `SequenceBusy` can arise only for callers outside of Tsonic. An exported async sequence checks its state and raises it.
- An error while closing goes to the one who closes. The state is "ended" before the cleanup begins.

## 9. Results from other threads

Everything that ends later ends outside of the program: a descriptor, a time, another thread. The loop itself waits for all three, so no library has a loop or threads of its own. A native file uses this part of the runtime ([part 6](06-libraries.md#8-native-files)):

    from tsonic_runtime.loop import Loop, Handler, Timer
    from tsonic_runtime.task import Pending, Sender, Signal, Work

| | What it does |
| --- | --- |
| `loop.readable(descriptor: Int32) raises -> Pending[NoneType]` | ends when `read` or `accept` would not wait, and also when the other side has closed or there is an error, which the next call then reports. A regular file is always ready. |
| `loop.writable(descriptor: Int32) raises -> Pending[NoneType]` | the same for `write` and for the end of `connect` |
| `loop.sleep(nanoseconds: UInt64) -> Pending[NoneType]` | ends after this time |
| `loop.work(work: W) -> Pending[W.Result]` | runs `work` on a thread of the pool and gives its result or its error |
| `Pending[T](value)` | a result that is there already |
| `Pending[T](loop)`, then `pending.sender(loop) -> Sender[T]`, once | a result that a thread of the library gives |
| `sender.send(value)`, `sender.fail(text)` | gives it, on any thread. Both use the sender up. A sender that goes away without either gives the error `The operation ended without a result`. |
| `Signal(loop)`, then `signal.pending() -> Pending[NoneType]`, once, and `signal.wake(loop)` | a wait that the same thread ends, without a value and without the inbox. Nothing goes on inside of `wake`; the wait ends with the next turn of the loop. A second `wake`, and one after the wait was closed, do nothing. The loop does not count a signal before it is given, because nothing outside ends it. |
| `loop.finish(pending, place) -> T` | runs the loop until this result is there. Only for programs that are written by hand, such as the tests of a library. |
| `loop.call(nanoseconds: UInt64, handler: H) -> Timer`, `loop.cancel(timer)` | calls a handler on the thread of the loop after this time, without a task. `cancel` releases it. A timer that has ended is ignored. |

    trait Work(Movable, Deinitable):
        comptime Result: Movable & Deinitable
        def run(deinit self) raises -> Self.Result: ...                          # on another thread

    trait Handler(Movable, Deinitable):
        def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]: ...   # the time until the next call, or None

A function that gives a `Task<T>` in its declaration returns a `Pending[T]`. The call makes the task of it.

    # sleep.ts:    export declare function sleep(ms: uint32): Task<void>;
    def sleep(mut loop: Loop, ms: UInt32) -> Pending[NoneType]:
        return loop.sleep(UInt64(ms) * 1_000_000)

    # names.ts:    export declare function lookup(name: string): Task<string[]>;
    struct Lookup(Work):
        comptime Result = List[String]
        var name: String
        def __init__(out self, name: String): self.name = name
        def run(deinit self) raises -> List[String]: return addresses(self.name)
    def lookup(mut loop: Loop, name: String) -> Pending[List[String]]:
        return loop.work(Lookup(name))

**The rest is written in Tsonic.** A socket needs a few native functions that do not wait, and `readable`:

    export async function receive(socket: Socket, count: uint32): Task<uint8[]> {
        while (true) {
            const part = tryreceive(socket, count);        // null: nothing there yet
            if (part !== null) return part;
            await readable(socket.descriptor);
        }
    }

On Linux a process (`pidfd_open`), a signal (`signalfd`) and a change of a folder (`inotify`) are descriptors as well.

**Rules for a native file.**

- A descriptor has at most one wait for reading and one for writing. A second one raises. The descriptor stays open until its wait has ended or was closed.
- A function that begins something keeps no loan of an input. It takes copies.
- `Work`, its result and what a `Sender` sends change their thread. The author states that they can.
- `run` and a sender have no `Loop` and call nothing of the program.
- A failure of a `Handler` ends the program like an error of `main` that nobody caught.

**Waiting.** The loop sleeps in `epoll_pwait2` until the earliest time. A descriptor is registered at its first wait. The inbox has an `eventfd` with which another thread wakes the loop. Both are made at the first wait for something outside, so a program without one opens nothing. After waking the loop handles the inbox, then the descriptors, then the times. A program must not rely on this order. macOS needs `kqueue` in the same place.

**The pool** belongs to the loop, because Mojo has no variables outside of functions; a program with one loop has one pool. It is made at the first `work` and has at most 4 threads, each started when there is work and all others are busy. When the loop ends, work that has not begun is released, and nobody waits for work that runs: its thread releases the result.

**State of a library.** A native file cannot keep anything between two calls by itself. It gets a place in the loop:

    struct Counts(Movable, Deinitable):
        var of: Dict[String, UInt32]
        def __init__(out self): self.of = {}

    # count.ts:    export declare function count(label: string): uint32;
    def count(mut counts: Counts, label: String) -> UInt32: …

- The state is a struct of a native file of the same package with `__init__(out self)`. A function that needs it has it as an input for change before those of its declaration. There is one value for each thread and struct. It is made at the first call and released once with the loop.
- **The place has a number** that the backend gives while it writes the output, so a call finds it without a search. It is a place like that of a constant which the loop keeps ([part 2](02-values.md#11-constants)): `count(loop.kept(3, state[Counts])[], label)`.
- A function with a state has no function as an input, so it cannot be called again while it changes the state. MOJO_LINK names such a function.
- A function that needs neither the loop nor a state gets nothing. For all others the caller has the loop as an input, which `Callers` of `Program` finds from the external functions that the backend marks.

**The token.** A `Sender[T]` has a token and a share of the inbox, which is a block of its own that lives as long as the loop or a sender.

| | The sender | The owner of the loop |
| --- | --- | --- |
| a result that may change its thread | puts it into the inbox and wakes the loop | takes it out. If the token is good, the result goes into the `Pending`. If it is stale, the result is released here. |
| the loop is gone | releases it | |
| a result that is bound to the thread of the owner | never has it. It sends only a sign, `Sender[NoneType]`. | the value is made here, from what the operation left, and used or released here |

- **Who is first decides.** A sender asks under the lock whether the inbox is open, and puts its result in, in the same step. From then on the loop owns the result. The end of the loop closes the inbox under the same lock. So each result has exactly one owner at every moment.
- Closing does not wait for an operation outside. A sender never gets a pointer to a frame.

**Tried** (P17): the example of [section 3](#3-where-a-frame-lies), and 20,000 rounds in which a task is closed while another thread sends its item. The four outcomes all occurred: taken, closed with the wake already in the queue, item came late, loop was gone. The slot was used again at once and never got a wrong wake. Every item was released exactly once, also under the address checker and the thread checker. These programs had a queue for ready tasks beside the inbox, which this design does not have any more. The tokens are the same.

## 10. Threads

The language starts no thread. A native file or a library does, with what Mojo or the operating system has for it. `Shared`, `Atomic` and `Mutex` work between threads.

- **A task stays on its thread**, from its first statement to its release, and so do both kinds of sequence. Going on, closing, taking an item and releasing a result happen on the thread of the loop.
- **What may go to another thread** is decided by the shared compiler (`Sendable`, `Shareable`). It refuses `Task`, `Sequence` and `AsyncSequence` in every place. Mojo has no such traits, so nothing is written for them, and there is no second check here. To do work on another thread, a program sends the inputs and starts the task there.
- So a frame needs no lock and no atomic count.

## 11. An entry that waits

`project/start` writes `start.mojo` through the ordinary tree and printer:

    startModule(files: mut<RuntimeFiles>, module: string, name: string, fails: boolean, waits: boolean): MojoFile

The signature of the entry says whether it gives a task, not the form of its body: a plain function can give one too.

| `main` | Start |
| --- | --- |
| `main(): void` | calls it, with a loop if it needs one. Every task that it started has ended or was closed when it returns. The program ends then, also if a library has registered work. |
| `main(): Task<void>` | makes the loop, calls it once, runs the loop until the task has ended, takes its outcome once |

    create the loop
    try
        entry = program(loop)
        loop.run(entry^)
    on failure
        keep the failure
    end the waits, handle what only the owner may release, close and release what is left
    report the last failure, if any

- A failure is protected if `fails` or `waits` is true, because a task can fail after a call that did not.
- If the call itself fails, there is no task to close.
- **An error that nobody caught** is written as `Error: <text>` with its place to the error output, and the exit code is 1. `main` of Mojo could only raise its own `Error`. The report comes after the cleanup, because it ends the process. A failure after a wait gives the same text, place and code as one before it.
- **A wait that nothing can end** ([section 5](#5-the-loop-of-a-thread)) is reported in the same way. As long as a registration is there, the program sleeps without a limit of time.
- A library as output has no start file.

## 12. Tests

| Proof | Group |
| --- | --- |
| the text of a frame, a wait, the way back into two loops and a branch | output |
| the example of section 3; 1,000,000 awaits of ended tasks without a growing stack and without an entry; a chain of tasks that end after each other | programs |
| every state of the table in section 6, each with and without an error in the cleanup | programs |
| the rounds of P17 and P22 with the final loop: a sender that goes away, a late delivery, a slot that is used again, the end of the loop against a delivery; also with the thread checker | runtime, programs |
| the thread of entry, of each step, of the close and of the release, for a task, a generator and an async generator; two loops on two threads; a value across a wait that may not change its thread | programs |
| an entry of each kind: ends at once, fails before it returns, fails later, fails while it closes, is woken by a timer from sleep, loses its last sender, waits for something that nothing can end | programs |
| an exported function with the loop as an input, called from Mojo | programs |
| two waits for one descriptor, a closed pipe, a regular file, 1,000 times in random order, work that fails, work that runs when the loop ends, a handler that cancels itself, a state used from two modules | runtime |
| an async generator whose item arrives while the function around it waits: one item for each request | programs |
| items of a sequence, five nested awaits | cost |
