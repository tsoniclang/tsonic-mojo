# 5. Tasks, sequences and threads

How a body that waits becomes a frame with a step, and what runs it. The rules of the language are in [part 9](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md) and [part 15](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/15-iteration-and-async.md) of the specification.

Each body has a struct with a state. It can close at every point, including when nobody awaits its task. Mojo 1.3.0 has no way to release an unawaited coroutine with its captured owners. Nested awaits also fail to compile for some return types and optimization levels ([P34](../measurements.md)).

Immediate close of an owned task is a Mojo guarantee. The common checker proves the safety of closing on every target. The [upgrade criteria](../HLD.md#when-to-use-mojos-native-async) require stable async, nested chains at both optimization levels and memory-safe release of every owner. Refuse or document differences of timing and order. Report performance and defer on cost only for a severalfold slowdown of an ordinary await. Run both P34 probes on each upgrade.

## 1. Files

The shared verifier supplies `reached` separately from `completes`. Only reached suspensions are numbered. An unreached operation needs no frame storage, loop registration or background work. A reached call without a return still runs.

Use `Verified.nextReached(start)` for the plan. Number suspension points in written order with `Verified.reached(id)`. A block writer asks `Verified.reached(id)` and stops at the first unreachable operation. Only structural walks that need every row use the bound `allOperations`.

| File | Owns | Excludes |
| --- | --- | --- |
| `selection/frames` | the name and the number of each frame: of a body that waits, and of an external function that gives a task | the frames |
| `emit/slots/point` | the points of a body in their order, and which blocks and operations contain some | the statements |
| `emit/slots/mention` | where a body uses each slot, before or behind a point | |
| `emit/slots/home` | what stores each slot: a variable, a `Space`, a `Keep`, a field of the frame | when it is filled |
| `emit/control/resume` | the way back to a point: groups of statements and their tests | |
| `emit/control/suspend` | `Start`, `Await`, `Yield`, `Advance` | |
| `emit/slots/field` | the names, types and first values of the fields of a frame | what is a field |
| `emit/types/activation` | the struct of a frame, its `step`, and the function of the source that makes it | the body |
| `emit/types/sequence` | the struct of `Sequence<T>` with a branch for each generator | |
| `emit/values/guard` | the statements around the body of a `try` with a finalizer | the finalizer |
| `emit/control/finalizer` | the ways that lead through a finalizer, and how each goes on behind it | |
| `emit/types/frames` | the module `tsonic_frames` with `stepframes`, `closeframes` and `newloop` | |
| `runtime/async/frame` | `Base`, `Keep`, one step and the close of a frame, `Task`, `AsyncSequence` | |
| `runtime/async/callback` | the end of a callback and the owning block of a typed call | the meaning of a call |
| `runtime/async/events` | the two hooks of the first thread, their delivery and immediate exit | lists of listeners |
| `runtime/async/loop` | the loop of a thread: the queue of frames, tokens, the inbox, descriptors, times, what it keeps | |
| `runtime/async/poller` | descriptor watches, the kernel wait and its optional idle time | delivery to a handler |
| `runtime/async/pool` | the threads for `loop.work` | |
| `runtime/async/task` | `Pending`, `Sender`, `Signal` and `Work` for native code | |
| `project/start` | the start of the program | |

## 2. The frame

Each body that can wait has a struct, the **frame**, and a function with its code:

    struct load_frame(Suspended):
        var base: Base[String]           # number, state, what it waits for, who waits for it, the error, the result or the item
        var name: Keep[String]           # inputs and slots that live across a point
        var tx: Keep[Tx]
        def step(mut self, mut loop: Loop) raises Failure -> Step: return load_step(placeas[load_frame](self), loop)
        def drop(mut self, mut loop: Loop) raises Failure: …      # a planned result that nobody took

    def load_step(mut frame: load_frame, mut loop: Loop) raises Failure -> Step: …

    def load(mut loop: Loop, var name: String) -> Task[String]:
        var at = makeframe(load_frame(base=Base[String](), name=Keep[String](), tx=Keep[Tx]()), 4)
        placeat[load_frame](at).name.fill(name^)
        runframe[load_frame](at, loop)
        return Task[String](at)

- **A frame lies in a block of its own** from its first step to its end and never moves. So a pointer into it stays valid while the body waits, and no loan has to be made again. The language guarantees that nothing changes the place of such a loan ([part 9, section 6](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/09-concurrency.md#6-threads)). The price is one block for each call. A frame inside the frame of its caller would save it, but needs a second form of every rule in this part, so there is none.
- **The function of the source** makes the empty frame in its block, moves the inputs into its fields there, and runs the first part: with `runframe`, or with `beginsequence` for a body that does not need the loop. A loan of the caller is a pointer in the frame that only the first part uses. The environment of an arrow is such an input.
- **What is a field** (`emit/slots/home`): each input, each flag, and each slot that is used on both sides of a point. A point has two sides: what it takes is before it, and what it gives is behind it. An operation with blocks that contain points counts as both. The slots of `live` are fields too, such as the owner of a loan. Every other slot is a variable of `step`.
- A function value holds only the address of its environment. An inline environment created in this body has its own field under [part 4 §6](04-functions.md#6-function-values). It stays in place even when the value moves between slots.
- Reserve `base`, `step`, `drop` and `self` before naming frame fields. Each field is also an input to the fieldwise initializer. Mojo 1.3 treats `self` as its receiver even in backticks. A slot with a reserved name gets a free numbered name at construction and keeps it in every step.
- **A field is a `Keep`**: storage and a `Bool` that says whether something is in it. What is left in it ends with the frame, except a planned value, which the plan takes out on every way. A slot that would be a `Space` as a variable ([part 3](03-loans-and-releases.md)) is a `Space` as a field, because the plan knows whether it is full.
- `step` is generic in nothing. It gives `stepwaits`, `stepitem` or `stepends`, and an error by `raises`.
- A struct whose fields have loans has origins as parameters, like the environment of an arrow ([part 4](04-functions.md#6-function-values)). Both `step` and `drop` use the same frame with wildcard origins through `placeas` before handing anything to an external function. In particular, `drop` takes the unreceived result or item through this view so that its nested origins match the release function. The frame stays in place. A frame without origin parameters needs no conversion.

**Points.** `Start`, `Await`, `Yield` and an `Advance` that waits are the points of a body. They have the numbers 1, 2, … in the order in which the body is written. `state` is the number where the body goes on.

**The way back.** Mojo has no `goto`, so a step begins at the top and skips to its place. The written loops and branches stay. In a block with points the statements between two points are one group:

    # for (let i = 0; i < n; i += 1) { check(i); yield text(i); }
    var resume = frame.base.head.state
    while True:
        if resume == 0:
            if not (frame.i.at() < frame.n.at()): break
            check(frame.i.at())
            frame.base.value.fill(text(frame.i.at()))
            frame.base.head.state = 1
            return stepitem
        if resume == 1:
            if frame.base.head.closing: raise closed()
            resume = 0
        frame.i.at() += 1

- A group before a point has the test `resume == 0`. The last group of a block has none, because `resume` is 0 by then.
- A branch with points computes its test before it, into a variable that is `False` first. It is taken if the test is true or if `resume` is one of its points: `if test or 2 <= resume <= 3`.
- An operation with points that is followed by another point is skipped if `resume` is larger than its last one.
- A `try` is entered again. The `try` around a group ([part 3](03-loans-and-releases.md#7-releases)) ends with the group.
- A handler with points stands behind its `try`: the `except` keeps the error and sets a variable, and the block behind it is taken like a branch.
- A step of a loop that contains a point is written once, behind an inner loop with one round for the body. A `continue` leaves the inner loop. Enter this round if `resume` is smaller than the first point of the step. The round has its own groups. Start the first group of the step **after** the round. Otherwise its test for zero hides the way back to a point in the body.

**Check while writing.** `emit/control/resume` writes the equality test of each entry with its own number. These numbers must increase in the order written. Unreachable code can leave gaps. Keep the last entry written at the start of each group. A test for zero must enclose no new entry. A test for an upper bound must admit the last entry inside it. Violation of either rule is a compiler error.

The other form, one loop over numbered states, was measured with the same generator (P11):

| ns for each round, 200 million rounds | |
| --- | ---: |
| plain loop without a generator | 0.61 to 0.65 |
| iterator written by hand | 0.66 to 0.71 |
| written loops with skipping | 0.74 to 0.92 |
| one loop over states | 1.16 to 1.24 |

The optimizer can still see the loop in the first form. So this backend needs the suspensions of a body and what lives across each, and not a body that is already cut into states.

## 3. Tasks and frames by number

A task makes progress without being awaited. In this example A must go on although `main` waits for B:

    const a = signalAfterTimer(event);       // awaits a timer, then signals
    await waitFor(event);                    // B
    await move(a);

So what a task waits for knows the task, and not the one who has the `Task`. `Task<T>` is `Task[T]`: the address of the frame. It can be moved, returned and stored.

The loop does not know the type of a frame. Mojo refuses the address of a function in a circle of functions ([part 4](04-functions.md#6-function-values)), so the frame has a number, and one generated module that the program never uses has two functions with a branch for each:

    def stepframes(at: Address, mut loop: Loop):
        var number = headat(at).number
        if number == 4: return runframe[load_frame](at, loop)
        …
    def closeframes(at: Address, mut loop: Loop) raises Failure: …
    def newloop() -> Loop: return Loop(stepframes, closeframes)

A program with native callback inputs also has `newloop`, even without frames. It constructs the typed table of [part 4](04-functions.md#6-function-values) in the loop's constant storage, before any program code runs. The addresses of the ordinary call and release operations come from the selected function types. No loan of the table lasts across a callback. The table lives until all handlers and library states have ended. There is no table, storage slot or extra lookup in a program without native callbacks.

`start.mojo` makes the loop with `newloop`, and so does code of Mojo that calls an exported function.

**An external function that gives a task** returns a `Pending[T]` ([section 9](#9-results-from-other-threads)). The call makes a task of it: `answers(number, sleep(loop, ms), loop, place)`. Its frame `Answer[T]` is written in the runtime and has a number of its own for each function.

### Background calls

`Background` consumes the task after its call returns. The loop of the calling thread owns the frame. It can outlive the caller, so the caller cannot store the frame inline. No loan of the caller survives the transfer. A named task still closes at its ordinary release. Moving one into a statement alone does not transfer it to the loop.

Use the loop's existing places and ready queue. A background place owns the frame until completion or shutdown. Its registration never counts as an external source of wakeups. A count of occupied background places controls draining. Queue an already answered task for delivery in a subsequent turn. A suspended root queues its delivery on completion. Delivery removes its registration exactly once, releases the result through the frame's own drop, frees the frame and offers a failure to `unhandled` as a task error. An unaccepted error ends the program with status 1. The caller's handler has no claim on that failure.

On normal entry return, including on a worker, run turns while the count is positive. A turn can start other tasks. A timer, descriptor or listener alone does not prolong an otherwise finished entry. If no frame is ready and no external operation can wake the loop, end the remaining registrations. A failed entry closes outstanding background frames before ending the loop. Explicit exit does not drain. Remove each registration before cleanup so reentrant work cannot release it twice. Do not leave queued addresses to released frames.

## 4. Await

**End of a known frame.** The common `makerOf` and `frameBody` queries identify a unique task producer across single assignments and whole moves. After taking the answer or failure from a finished frame, free it directly with its concrete frame type. Use the existing dispatch when the call is indirect, a forwarding function, a parameter, a capture or one of several producers. This changes neither how the frame starts nor how an unfinished task is closed. Keep one allocation per task. An owned temporary without a release needs a field only where the common live facts say it crosses a wait.

    frame.base.head.inner = task^.leave()
    resume = 2
    if resume == 2:
        if frame.base.head.closing: …; raise closed()
        if waits(frame.base.head, 2): return stepwaits
        resume = 0
    var text = received[String](frame.base.head, loop)

- **Calling an async function** runs its first part inside the call, up to its first real wait. If it ends there, the frame has the result.
- **`await`** first looks whether the task has ended. If it has, the body goes on in the same step, without the loop. A loop with a million `await` of ended tasks is a loop.
- **If it has not ended**, `waits` stores the state, notes in the inner frame who waits for it, and `step` returns up to the loop.
- **A task that ends** puts the frame that waits for it into the queue of the loop. The loop steps it with its next turn. So a chain of tasks that end after each other needs no growing stack.
- `received` takes the result or raises the error, and frees the block.

The specification does not say which of two tasks that are both ready goes on first. A program must not rely on the order that follows from this section.

**A real wait** always ends outside of the program: a timer, another thread, a library. Its outcome comes through the inbox.

## 5. The loop of a thread

Each thread that runs async code has one `Loop`. When nothing can go on, the thread sleeps.

    struct Loop:   step, close: the functions for a frame by its number
                   ready:   the frames that can go on, in their order
                   places:  slot -> { turn, waiter }     what waits for something outside
                   inbox:   outcomes in the order in which they arrive, with one lock
                   times:   a heap of the times that are waited for
                   made:    constants and states of libraries by their number, made at their first use
    struct Token:  slot, turn

- **One turn** of the loop steps one frame of `ready`, or handles one entry of the inbox, which puts the frame that waits for it into `ready`.
- **An entry** in the inbox is a token with a result, an error, or only a sign. The loop takes all entries out in one step of the lock, and handles them in the order in which they arrived.
- **A token** names one wait of one task. It is not an address. `turn` of the slot goes up when its wait is over: its outcome was taken, or it was closed. A token is good only while its `turn` is the one of the slot, and only until an outcome has arrived. So a wait gets exactly one outcome. A second wake before the outcome is taken finds the same number and that an outcome `arrived`, and does nothing. A wake for an earlier wait of the same live task and a wake after a close find another number and do nothing, also if the slot has a new task by then (P22). A native handle for a `Signal` confined to one loop can implement `Identifiable` by comparing both `signal.token.slot` and `signal.token.turn`. Two different loops can use the same numbers.
- **A sender on the same thread**, such as a library that calls back during a call, puts its entry into the inbox like every other. No task goes on inside a call of the program.
- **The loop is an input.** Mojo has no variables outside of functions. A function gets the loop as a hidden first input if it can start a task, also in a release, or if it reaches a constant that the loop keeps ([part 2](02-values.md#11-constants)), both also through what it calls. `Program` says which functions these are. The function that calls a function value or an interface value has it if one of its branches needs it ([part 4](04-functions.md#6-function-values)).
- **An exported function** that needs the loop has it as a visible first input: `def load(mut loop: Loop, name: String)`. Code of Mojo makes a loop for its thread with `newloop` and passes it. So such a function cannot be called without one.
- **Idle time** belongs to the poller of one loop. Native files import `measureidle(mut loop: Loop)` and `idletime(loop: Loop) -> UInt64` from `tsonic_runtime.poller`. The first call of `measureidle` starts the count at zero. Repeating it keeps the count. Before that call `idletime` returns zero and the poller tests just the flag. Count monotonic nanoseconds around a kernel wait with a positive timeout or no deadline. Exclude a zero timeout, delivery, callbacks and time spent running tasks.
- **Sleeping** is in [section 9](#9-results-from-other-threads). A sender writes to the `eventfd` after its entry is in the inbox, so a wake before the sleep is not lost. The lock of the inbox is `pthread_mutex_t`. Mojo's library has none.
- **What several threads change** is reached only through a raw address, and never lies in a struct that a function gets as `mut`. For Mojo `mut self` says that nobody else touches these bytes: at `-O1` a call of `next(mut self)` got all 72 bytes of the pool by value and wrote them back at its end, with an owner count and a lock that other threads had changed in between. So a lock and a condition have a block of their own, and the state that a lock protects is a struct beside the counts.

**When the loop may sleep.** The loop counts what it waits for: descriptors, times and senders. Each is counted before the call that began it returns, and it ends once: by its outcome or by the close of its wait. A sender cannot be lost, because one that goes away gives an error. If a task is left, no frame is ready and nothing is counted, nothing can bring the outcome, and the loop reports it as an error of the program ([section 11](#11-an-entry-that-waits)).

**The end.** The loop closes the inbox and takes everything out, in one step. The values are released after the lock is given back, because a release can run code of the program. Then the states of the libraries are released, the last one first, and the constants after them, because a state can still use a constant. So the loop has a list of each, and one table of addresses for both.

## 6. Closing

`endframe` closes a frame in two passes.

1. **From the outer frame to the inner one: nothing is delivered any more.** `closing` is set in each frame, nobody waits for it, and it leaves the queue. No code of the program runs in this pass.
2. **From the inner frame to the outer one: the cleanup.** `closeframe` first closes what the frame waits for, with all of its cleanup. Then it releases an item or a result that nobody took. Then it steps the frame once more, which goes to its point as always, and frees the block.

At a point, a frame that is closing writes the releases of the way `closed` and raises the failure `closed()`, which nobody sees outside of `closeframe`:

- The list is the one of the exits up to the next finalizer around the point. The finalizer runs, and what follows it is behind it ([part 4](04-functions.md#11-errors)).
- **Arrival at a loop.** A break or continue from a closing finalizer keeps the closing edge through every intervening finalizer. At its destination clear both closing and the local resume number before running a step, another round or the code after the loop. The loop must enclose the suspension. A jump inside a loop local to the finalizer cannot end the outer closing edge. A return continues outwards. This is the closed edge of part 9 of the shared specification.
- **While closing it passes every enclosing handler.** An `except` whose body contains a point begins with `if frame.base.head.closing: raise failure^`. A handler without points inside belongs to a finalizer or to what a finalizer calls and works as always. CLOSE01 of the shared compiler guarantees that the cleanup does not wait.
- A request that is open while a sequence closes gets the end, and no item.
- An error of the inner frame is kept while the outer one cleans up. The last one goes to whoever closed.
- A chain of tasks in which each one has the next closes by nested calls, because each close runs a body. This is the exception to the rule for [deep structures](03-loans-and-releases.md#9-deep-structures): at a great depth the native stack ends, and with it the program, as in every recursion that is too deep. Such a chain arises only if a program puts each task into the next one, as in `t = link(move(t))`. One that comes from calls was made with the same depth of stack.

| State | Close |
| --- | --- |
| a sequence that was not asked | the point `Start`: releases the inputs |
| waits for a task | closes the inner frame completely, then the cleanup of the body |
| an item that nobody took | releases it, then the cleanup |
| waits at a `yield` | the cleanup |
| ended | releases a result that nobody took |

## 7. Sequences

- Nothing of the body runs before the first request. The function of the source runs up to `Start`, which is the first point.
- `Sequence<T>` is a generated struct with the address of a frame, and with a branch for each generator of this type in the program, as a function type has one for each function. With one generator the call is direct and Mojo can write its body in place.

      struct Sequence_2(Movable, not Deinitable):
          var at: Address
          def next(deinit self, mut loop: Loop) raises Failure -> Optional[Address]: …      # nothing at the end
          def release(deinit self, mut loop: Loop) raises Failure: …

- An `Advance` takes the sequence, asks, and gives it back with an item:

      var found = rows^.next(loop)
      if found is None: break
      rows = Sequence_2(found.unsafe_value())
      var row = takeitem[String](found.unsafe_value())

- **The step of a generator** has `@always_inline` when the generator asks no other sequence for items. Otherwise its calls could form a cycle. For a single generator without a second source of matches, inline the forwarding `next` method too. Its step keeps its own rule. Mojo can then keep the state in registers inside the loop (P35).
- After the end or an error the frame is gone. The common call graph treats advancement and release of a sequence as calls with an unknown effect. Both `next` and `release` take the loop. Within the dispatch, each generator gets the loop only when its body needs it.
- **`yield*`** is a loop over the inner sequence in the generator that passes each item on by a move.
- The loop that asks for the items is in [part 4](04-functions.md#9-loops-over-values).

## 8. Async sequences

`AsyncSequence<T>` is `AsyncSequence[T]`, the address of a frame with both kinds of points. An `Advance` that waits is a point:

    asks(frame.base.head, rows^.leave(), loop)        # one step of the sequence
    resume = 3
    if resume == 3: …                                 # as in section 4
    var found = arrived(frame.base.head, loop)

- **Items that are ready at once** are a loop in the caller. 100,000 of them need no growing stack.
- An item is asked for only by an `Advance`, so the next one is never prepared early, and a second request while one is open cannot be written.
- An error while closing goes to the one who closes.

## 9. Results from other threads

Everything that ends later ends outside of the program: a descriptor, a time, another thread. The loop itself waits for all three, so no library has a loop or threads of its own. A native file uses this part of the runtime ([part 6](06-libraries.md#8-native-files)):

    from tsonic_runtime.loop import Loop, Handler, Timer
    from tsonic_runtime.task import Pending, Sender, Signal, Work

| | What it does |
| --- | --- |
| `loop.readable(descriptor: Int32) raises -> Pending[NoneType]` | ends when `read` or `accept` would not wait, and also when the other side has closed or there is an error, which the next call then reports. A regular file is always ready. |
| `loop.writable(descriptor: Int32) raises -> Pending[NoneType]` | the same for `write` and for the end of `connect` |
| `loop.interrupt(descriptor: Int32)` | removes both waits immediately and queues their answers. It does nothing if neither is pending. As for readiness, each waiter must check its state again. |
| `loop.sleep(nanoseconds: UInt64) -> Pending[NoneType]` | ends after this time |
| `loop.work(work: W) -> Pending[W.Result]` | runs `work` on a thread of the pool and gives its result or its error |
| `Pending[T](value)` | a result that is there already |
| `Pending[T](loop)`, then `pending.sender(loop) -> Sender[T]`, once | a result that a thread of the library gives |
| `sender.send(value)`, `sender.fail(text)` | gives it, on any thread. Both use the sender up. A sender that goes away without either gives the error `The operation ended without a result`. |
| `Signal(loop)`, then `signal.pending() -> Pending[NoneType]`, once, and `signal.wake(loop)` | a wait that the same thread ends, without a value and without the inbox. Nothing goes on inside of `wake`; the wait ends with the next turn of the loop. A second `wake`, and one after the wait was closed, do nothing. The loop does not count a signal before it is given, because nothing outside ends it. |
| `loop.finish(pending, place) -> T` | runs the loop until this result is there. Only for programs that are written by hand, such as the tests of a library. |
| `loop.call(nanoseconds: UInt64, handler: H) -> Timer`, `loop.cancel(timer)` | calls a handler on the thread of the loop after this time, without a task. `cancel` detaches it without running user code. A timer that has ended is ignored. |
| `loop.register(handler: H) -> Timer` | keeps the same kind of handler without a deadline. It first runs after a refresh. A result of `None` makes it idle again. An interval schedules another call. |
| `loop.refresh(timer, nanoseconds)` | starts the time again on the same token. After cancellation or the last call it does nothing. During a call the new deadline takes precedence over the interval returned by the handler. |

    trait Work(Movable, Deinitable):
        comptime Result: Movable & Deinitable
        def run(deinit self) raises -> Self.Result: ...                          # on another thread

A registration uses the timer’s place, with a wait for refresh. It counts as a reason to sleep only while its deadline is in the heap. An idle registration cannot keep a turn waiting. Repeated refreshes replace that one deadline. A refresh during a call survives its return, including a return of `None`. Cancellation takes priority and ends the handler once, after a running call returns. A failed call and the end of the loop also end it, as for timers.

    trait Handler(Movable):
        def call(mut self, mut loop: Loop) raises Failure -> Optional[UInt64]: ...   # the time until the next call, or None
        def end(deinit self, mut loop: Loop) raises Failure: ...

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

On Linux the loop can also wait on a process (`pidfd_open`), a change of a folder (`inotify`) or the event counter (`eventfd`) to which the signal handler writes. A listener can be installed after other threads have started, so the library cannot rely on blocking the signal in every thread.

**Rules for a native file.**

- A descriptor has at most one wait for reading and one for writing. A second one raises. Keep the descriptor open until the waits have ended, were given up, or were detached by `interrupt`.
- On close, change the state of the stream first and interrupt before closing or reusing the descriptor. The poller removes both registrations in one operation. An answer already collected has no registration left. As with a signal, a waiter resumes on a later turn. It checks its own state before using the descriptor. A side that is still open can try again and register another wait. A wait given up before delivery cannot affect a new wait in the same slot.
- A function that begins something keeps no loan of an input. It takes copies.
- `Work`, its result and what a `Sender` sends change their thread. The author states that they can.
- `run` and a sender have no `Loop` and call nothing of the program.
- The loop owns a handler in one block. The two thin functions of `Called` invoke it in place or take it out, free the block and call `end` once. A handler can own a [callback](06-libraries.md#8-native-files) with a planned release. Every handler implements `end`.
- Remove the handler from its place while calling it. Put it back only if its token still names that wait and another call is due. After a last call, a failure or self-cancellation, detach the wait before ending the handler. An end that fails replaces the call error. Cancellation from outside detaches immediately and puts the handler aside for the start of the next turn or shutdown. It cannot fail or reenter the program.
- Change a scheduled deadline by removing the old heap entry and inserting one for the same token. If the old time was already collected, discard its answer while the new time is in the heap. The loop empties its answers before collecting more. While a call is running, remember only the last requested deadline. Insert it after a successful return with a still valid token. A nested wait therefore cannot reenter the running handler.
- On shutdown detach all remaining handlers and end them before releasing library states. Repeat for handlers registered by their ends. Run no further timer or task. Finish all ends even after failure and report the last error by section 11.
- Offer a failure from running a handler to the uncaught hook after the handler has ended. When accepted, the turn completes and its caller continues waiting. Otherwise the error leaves `loop.turn()`. Whoever turns the loop closes what it waits for once, before propagating the failure. See section 11.

**Waiting.** The loop sleeps in `epoll_pwait2` until the earliest time. A descriptor is registered at its first wait. The inbox has an `eventfd` with which another thread wakes the loop. Both are made at the first wait for something outside, so a program without one opens nothing. After waking the loop handles the inbox, then the descriptors, then the times. Reserve room for the known batch of signals and ready descriptors before appending their answers. A program must not rely on this order. macOS needs `kqueue` in the same place.

**The pool** belongs to the loop, because Mojo has no variables outside of functions; a program with one loop has one pool. It is made at the first `work` and has at most 4 threads, each started when there is work and all others are busy. When the loop ends, work that has not begun is released, and nobody waits for work that runs: its thread releases the result.

**State of a library.** A native file cannot keep anything between two calls by itself. It gets a place in the loop:

    struct Counts(Defaultable, Movable):
        var of: Dict[String, UInt32]
        def __init__(out self): self.of = {}

    # count.ts:    export declare function count(label: string): uint32;
    def count(mut counts: Counts, label: String) -> UInt32: …

- The state is a struct of the same native file that is `Defaultable`. A function that needs it has it as an input for change before those of its declaration. There is one value for each thread and struct. It is made at the first call and released once with the loop.
- **The place has a number** that the backend gives while it writes the output, so a call finds it without a search. It is a place like that of a constant which the loop keeps ([part 2](02-values.md#11-constants)): `count(state[Counts](loop, 3)[], label)`.
- No native file has a function as an input ([part 6](06-libraries.md#5-forms)), so none is called again while it changes its state.
- **A function that begins a wait can raise**, which is an error of the call and not of the task.
- A function that needs neither the loop nor a state gets nothing. For all others the caller has the loop as an input, which `Callers` of `Program` finds from the external functions that the backend marks.

A letter names the token of its wait. Only a letter with a result has a payload. The payload pairs the address of the result with the function that releases it. A letter with no payload needs no release function. Opening a letter transfers the result. Discarding a letter releases any result it still has.

**The token.** A `Sender[T]` has a token and a share of the inbox, which is a block of its own that lives as long as the loop or a sender.

| | The sender | The owner of the loop |
| --- | --- | --- |
| a result that may change its thread | puts it into the inbox and wakes the loop | takes it out. If the token is good, the result goes into the `Pending`. If it is stale, the result is released here. |
| the loop is gone | releases it | |
| a result that is bound to the thread of the owner | never has it. It sends only a sign, `Sender[NoneType]`. | the value is made here, from what the operation left, and used or released here |

- **Who is first decides.** A sender asks under the lock whether the inbox is open, and puts its result in, in the same step. From then on the loop owns the result. The end of the loop closes the inbox under the same lock. So each result has exactly one owner at every moment.
- Closing does not wait for an operation outside. A sender never gets a pointer to a frame.

**Tried** (P17): the example of [section 3](#3-tasks-and-frames-by-number), and 20,000 rounds in which a task is closed while another thread sends its item. The four outcomes all occurred: taken, closed with the wake already in the queue, item came late, loop was gone. The slot was used again at once and never got a wrong wake. Every item was released exactly once, also under the address checker and the thread checker. 

## 10. Threads

The language starts no thread. A native file or a library does, with what Mojo or the operating system has for it. `Shared`, `Atomic` and `Mutex` work between threads.

- **A task stays on its thread**, from its first statement to its release, and so do both kinds of sequence. Going on, closing, taking an item and releasing a result happen on the thread of the loop.
- **What may go to another thread** is decided by the shared compiler (`Sendable`, `Shareable`). It refuses `Task`, `Sequence` and `AsyncSequence` in every place. Mojo has no such traits, so nothing is written for them, and there is no second check here. To do work on another thread, a program sends the inputs and starts the task there.
- So a frame needs no lock and no atomic count.

## 11. An entry that waits

`project/start` writes `start.mojo` through the ordinary tree and printer:

    startModule(files: mut<RuntimeFiles>, module: string, name: string, entry: Entry): MojoFile

The signature of the entry says whether it gives a task, not the form of its body: a plain function can give one too.

| `main` | Start |
| --- | --- |
| `main(): void` | `program()`, or `program(loop)` if it needs the loop. Every task that it started has ended or was closed when it returns. The program ends then, also if a library has registered work. |
| `main(): Task<void>` | `finish(program(loop), loop, place)` runs the loop until the task has ended, and takes its outcome |

    def main():
        var loop = newloop()
        try:
            finish(program(loop), loop, "src/main.ts:1:1")
            endprogram(loop^)
        except failure:
            endprogram(loop^, failure^)

**Program events.** The first thread owns the optional `Int32` in `Loop.status`. The library can set or clear it. Only this thread can register a hook. A worker releases its own loop without program events. When the entry uses a loop, the launcher calls `endprogram(loop^)` on a normal return or `endprogram(loop^, failure^)` on failure. An entry without a loop has no hooks or status.

The loop keeps at most one `Called` for each of two hooks in `tsonic_runtime.events`. With no registrations there is no allocation and one test at dispatch. `onending(loop, hook^)` installs an `Ending` and `onuncaught(loop, hook^)` an `Uncaught`. The library registers each once and owns the listeners. Each hook implements `end(deinit self, mut loop: Loop) raises Failure` and has a read receiver during notification. Keep any mutable listener state separate from the hook, with no loan across a listener call.

1. An error of the entry, a handler or a library task with no receiver goes to `Uncaught.call(self, mut loop: Loop, failure: Failure, task: Bool) raises Failure -> Bool`. The library calls `unhandled(loop, failure^, task=True)` for the last case. The library first tries rejection listeners for a task and falls back to uncaught listeners. Other failures go only to uncaught listeners. A true result accepts the error. Otherwise propagate it as before. The failure carries the fact that it was offered, including a replacement from the hook, so it cannot be offered a second time on its way out of a turn. An independent failure still gets its own decision.
2. On normal completion or an accepted error, call `Ending.call(self, mut loop: Loop, before: Bool, code: Int32) raises Failure` once with `before=True` and the current status or zero. The library drains queued warnings before invoking `beforeExit`. Work started here gets no further turns.
3. Call the ending hook once with `before=False` for `exit`, even on failure. Pass the current status if set, otherwise one on failure and zero on success. A listener may change the status. The library calls the remaining listeners after an error. An error of either phase replaces an earlier error. Save the resulting status, release the loop, then report an outstanding failure with code one or apply the saved status. A failure of release takes precedence.
4. `exitnow(loop, code)` sets the status, runs only the exit phase, and ends the process immediately. A call from inside that phase ends the process directly. Abort and terminating signals run neither hook.

- **One consuming end.** A loop is `not Deinitable`. Every creator ends it with `loop^.end() raises Failure` on all paths. The end detaches and ends all handlers and both hooks, closes the pool and inbox, drops answers, releases library states and then constants in reverse construction order, and only then gives the last failure to the caller. A worker can handle that failure without changing the process status. Only `endprogram` on the first thread reports an unhandled failure and applies the status. If `main` failed, pass that failure into `endprogram`. As in `finally`, a failure of the end replaces it.
- **An error that nobody caught** is written as `Error: <text>` with its place to the error output, and the exit code is 1. `main` of Mojo could only raise its own `Error`. The report comes after the cleanup, because it ends the process. A failure after a wait gives the same text, place and code as one before it.
- **If the loop fails while `main` waits**, because of a `Handler` or a wait that nothing can end, `finish` closes the task of `main` with all of its cleanup and then gives the failure on. If the cleanup fails too, its error is reported instead, as for every `finally` that fails.
- **A wait that nothing can end** ([section 5](#5-the-loop-of-a-thread)) is reported in the same way. As long as a registration is there, the program sleeps without a limit of time.
- A library as output has no start file.

## 12. Tests

Run all immediate-close cases in `test/cases` with the original calls and trace order. Use named owners to test immediate close. Stand-alone background calls belong to the shared cases ([test design](08-tests.md)). Exercise already completed, suspended and failing tasks, worker and entry drain, release after the last turn, explicit exit and failure shutdown. Compare known and indirect producers with the same results and cleanup. Keep the reference's one block per task and the existing cost limit.

Separate processes check normal end, handled and unhandled failures, a handler failure followed by another turn, library rejection, a listener failure, immediate and nested exit, status changes, release and worker loop isolation.

| Proof | Group |
| --- | --- |
| the text of a frame, a wait, the way back into two loops and a branch | output |
| results, errors, order and closing of tasks, generators and async generators | cases: `concurrency`, `loops`, `failure` of the shared compiler |
| 1,000,000 awaits of ended tasks without a growing stack; 1,000 tasks inside each other; a result from a library, an error from it, and a sender that goes away | programs: `tasks` |
| every state of the table in section 6 that a program can reach, with and without an error in the cleanup | programs: `closing` |
| an item that nobody took and cancellation of a frame already queued, with frames written by hand | runtime: `frame` |
| an entry that fails before it waits, fails later, fails and closes a task that fails too, waits for something that nothing can end | programs: `early`, `latefault`, `closing`, `stuck` |
| a handler that fails while tasks, a sequence and a loop over it wait, with a cleanup that works and with one that fails too | programs: `handler`, `cleanup` |
| an exported function with the loop as an input, called from Mojo, with one loop on each of two threads; with both checkers | programs: `loops` |
| a sender that goes away, two waits for one descriptor, a closed pipe, interruption before and after collection, both directions and one side still open, a number of a descriptor that is used again, a regular file, 200 results of threads, work that fails, work that is closed while it runs, work that runs when the loop ends, a handler that fails, also during a wait, or cancels itself, a state | runtime: `loop` |
| idle time off until requested, unchanged on repeated requests, excluding zero-time polls and active work, including a 20 ms wait | runtime: `poller` |
| interruption before the first wait, invalid descriptors, a reader rearmed after a writer completes or is cancelled | runtime: `poller` |
| items of a sequence, five nested awaits | cost |
