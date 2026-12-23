# Bodies: from operations to statements

Covers `src/emit` without suspension. The input is a verified body: slots, blocks, operations, and the facts of `Program`.

## 1. Files of `emit`

| File | Owns | Excludes |
| --- | --- | --- |
| body | one body: its operations in their order | |
| source | the body and the answers about its slots: written at its use, only the name of a place, or a variable | |
| level, variable | the blocks of the output, and the place where the variable of a slot is declared | |
| frame | names of slots, open expressions, statements written so far | |
| operand | an operand as an expression, and where a result goes | how a place is written |
| place | a place as an expression: field, element, arm, referent, payload | |
| transfer | `Move`, `Copy`, `Borrow`, `Write` | |
| number | arithmetic, comparison, conversion, their checks | places |
| build, array, constant | objects, unions, arrays, lists, constants | |
| union | tests of an arm, `Widen` | |
| text | `Join` and the operations on texts | |
| call | conventions of the inputs, the result | which function: `Program` |
| closure, view | function values and interface values | layouts |
| shared | the calls for `Shared`, `Weak`, `Atomic`, `Mutex` | how they count |
| iterate | how a loop over a value goes on | |
| control | `Choose`, `Loop`, `Leave` | releases |
| crossing | which ways out of an outer loop need a flag | |
| failure | the `try` around operations with the same releases on failure | written `try` |
| grant | checks the rules G1 to G7 for loans in a finished body ([values.md](values.md), section 3) | proving what `Program` states |
| protect | `Protect` | |
| release | lists of releases, the release function of a type | when a list applies |
| suspend, resume | [suspension.md](suspension.md) | |
| library | [libraries.md](libraries.md) | |
| struct, module, link | what a module contains and imports | names, which the printer chooses |

## 2. Slots

A slot is one variable, declared where it is first written. If branches write it, it is declared before them without a value, and Mojo checks that every way fills it. A slot that nothing reads has no variable. A slot whose owner is there only on some ways has a flag (section 5).

**A loan that only names a place.** A temporary gets a loan of a place and keeps it while it is there, so nothing can replace that place. If the way to the place is fixed too, because it has only fields and an input, the temporary has no variable: every use of it is written as the place itself. `x += 1` is such a loan in core, and `x += 1` in Mojo.

Any other slot with a loan is a `Pointer`, with the origin for reading or the one for change as its `Borrow` says. It never gets a stronger loan than its type has. The slot of the source stays declared, and is not moved or replaced, until the last use of every loan that can refer to it (rule G3).

## 3. Operations

| Operation | Mojo |
| --- | --- |
| `Move` | `x^` |
| `Move` out of a field, an element or a block | `x.field^` if Mojo follows it, else `take(place)` of `slot` |
| `Copy` | `x` if Mojo copies it by itself, else the copy function of the type |
| `Borrow` for an input | the place itself |
| `Borrow` for reading, into a slot, field or result | `lend(place)` |
| `Borrow` for change, into a slot, field or result | `lendmut(place)`; for elements the base once, then `at[i]` |
| `Write`, first | `x = v` |
| `Write`, replacement of an automatic value | `x = v`. Mojo frees the old value. |
| `Write`, replacement of a planned value | the new value into a name, release of the old one, `x = v`. If the release fails, the new value is written and then the error goes on (P21). |
| `Pin`, `Unpin` | nothing |
| `Arithmetic`: `+ - *`, bits | the operator. All integer types wrap (P4). |
| `/`, `%` | functions of the runtime |
| `Compare`, `Not`, `Unary` | the operator |
| `Compare` of two loans for identity | their addresses |
| `Convert` | `T(x)`, with a check in place if it can fail |
| `Bound` | `if i >= n: raise bounds(…)` |
| `Test` | `x is not None`, or a comparison of the tag |
| `Begin`, `Complete` | in a constructor, the fields are assigned one by one. Mojo follows which are filled (P9). |
| `ArrayBuild`, `ArrayFill` | a list in brackets, `Array[T, N](fill=…)` |
| `ClosureBuild`, `InterfaceBuild` | [values.md](values.md), sections 4 and 5 |
| `Widen` | nothing if the form is the same, else a new union with the mapped tag |
| `Call` | `f(a, b)`; the receiver is the first input |
| `Join` | `join` of the runtime: it measures all parts, takes one block and writes them |
| `Find` | one search in the map. The result is the position of the entry, or none. The step to the value uses the position. |
| `Scope` | nothing; its slots are declared inside |
| `Leave` | section 6 |

**Division.** `//` of Mojo rounds down. Tsonic rounds toward zero. The function of the runtime divides the magnitudes as unsigned numbers and sets the sign. It uses only documented operations:

| ns (P4) | our function | the instruction itself | correcting `//` |
| --- | ---: | ---: | ---: |
| 32 bits, unknown divisor | 1.51 | 1.43 | 11.1 |
| 64 bits, unknown divisor | 1.39 to 1.43 | 1.40 | |
| 32 bits, divided by 10 | 0.78 | 0.55 to 0.68 | 1.98 |

The instruction can be reached only through `__mlir_op`, which Mojo calls unstable. For unsigned types `//` is right and is used.

**Checks** are in place, and only the failure is a call. If `Program` says that an operation cannot fail, no check is written.

**Integers from floats.** `Int32(3e10)` gives 0 and `Int32(nan)` an arbitrary number (P4), so the check comes first: the value is compared with the two limits of the type, and NaN fails both comparisons.

## 4. Order: when an operand is read

Mojo passes a variable by reference and reads it when the function or the operator runs. An operand that comes later can change it before that (P3). `a` starts at 1; `bump` adds 10 to it and returns 1:

| Written in Mojo | Result | Tsonic |
| --- | --- | --- |
| `a + bump(a)` | 12 | 2 |
| `two(a, bump(a))` | `two` gets the new `a` | the old one |
| `s + append(s)` with texts | the new text comes first | the old one |
| `(a + 0) + bump(a)` | 2 | 2 |

A value that was computed is safe; a place is not. A conversion that changes nothing, and a call that returns a loan, are still places in Mojo.

More cases that ran (P3): `o.inner.value + replace(o)` gives 51 instead of 6, `a[0] + set(…)` with a change through another loan gives 71 instead of 11, and a loan as a name is still read late. In `a[Int(i)] + bump(i)` the index was read in time, because its conversion is a call, but the element was not.

**Rule:** the whole calculation of a place is part of the read: its root, each index, each loan and each parent. A read is written at its use only if nothing between can change its root, any index, any loan on its path, or a parent that is replaced. Changes can come from a write, a move, a call with a loan for change, a call through a closure or an interface, a hook that runs in a release, and an operation behind a branch. Without a proof, the value is taken into a name first:

    var left = a
    return left + bump(a)

- The name is a value of its own. A loan would be read late again.
- A real loan, such as an input `mut<T>`, is never replaced by a copy. Its base and its indexes get names instead.
- Checks and errors keep their order: the check of an index runs where core has it.

The answer comes from the second function of `program/nesting`, for targets that read when the operation runs (S1). It says only when something is read. Whether an address, a copy or a block can be left out is decided separately, in `layout`. A test compares each program with one in which nothing is nested.

An operation that becomes a statement first gives a name to every open expression. A place, a loan of one and a constant stay open: the answer above says that they mean the same at their use, so a text is not copied for this. An expression is at most 100 deep.

## 5. Releases

The plan comes from `Program`. A list of releases is written at each way out of its scope: the end of the block, before `return`, `break` and `continue`, and in the handler of a failure. Releases of automatic values are left out.

    def save(items: List[Int32]) raises Failure -> Int32:
        var tx = Tx(1)
        var count: Int32
        try:
            count = write(tx, items)
        except failure:
            tx^.release()
            raise failure^
        tx^.release()
        return count

- Operations one after the other that have the same list on failure share one `try`.
- A release that can fail has its own `try`. The rest of the list runs, and a new error takes the place of the one that was on its way. If the body fails with E and the releases then throw A and B, each release runs once and B goes on. The same holds for closing a frame and for the list of pending work ([values.md](values.md), section 2). Tried in all three (P19, P21).
- The list at the end of several ways is written once for each way. Lists longer than four steps become a function of the module.
- **Flags.** An owner that is there only on some ways is kept in a `Slot` of the runtime beside a `Bool`. The facts `flags` say when it changes. A release reads the flag. At the end of the scope the storage is given up explicitly, so Mojo still checks that it is not forgotten (P1). For automatic values no flag is needed, because Mojo frees them on each way.

**The release function of a type** follows `Cleanup`: the hook with a loan of the whole value, then the parts in their order. It is `def release(deinit self)`, so Mojo checks that every planned part is released exactly once. For a union it is one branch for each arm that has something to release.

**Deep structures.** A type that can contain itself is released with a list of pending work and not by calls inside each other ([values.md](values.md), section 2).

## 6. Control

| Operation | Mojo |
| --- | --- |
| `Choose` | `if`, `elif`, `else`; `a if c else b` if both sides are short expressions |
| `Choose` with a value, of which one side leaves | `if` for the side that leaves; the other side goes on after it without a block |
| `Loop` with a step | `while True:` with the body, then the step. `while c:` if the loop begins with its condition. |
| `Leave` of the inner loop | `break`, `continue` |
| `continue` in a loop with a step | the step, then `continue`. The step of a loop is one short statement in practice, and its slots belong to it. |
| `Leave` of an outer loop | below |
| `Return` | `return value^` |
| `Throw` | `raise error^` |

**Out of several loops.** Mojo has no labels. A way out that passes a loop is `break` in it, and what follows is written after that loop. If the loop also ends in another way, a flag says which one it was. It is declared in the target loop before the loop that is passed, so each round begins with `False`:

    while i < n:
        var leave: Bool = False
        while j < i:
            if found(i, j):
                leave = True
                break
            j += 1
        if leave:
            break
        i += 1

Without another way, no flag is needed. The last one of several ways is never asked for, so Mojo sees where control ends. With a flag Mojo sees ways that nobody can take, on which a variable has no value. So in a body with a flag a number, a truth value or a text that is declared without a value begins with 0, `False` or an empty text.

## 7. Loops over values

| Source | Goes on by | Item | Cost |
| --- | --- | --- | --- |
| `T[N]`, `T[]`, `Slice<T>` | a number, without a check, because the source cannot change | the place `at[i]` with the base taken once; a number is copied | the same machine code as `for x in list` (P8) |
| class with `Indexed<T>` | a number up to `count()`; `at` is an ordinary call that can fail | the pointer that `at` returns | one call for each item |
| interface value `Indexed<T>` | the same through the table | the same | one call through a pointer |
| `string` | the next place in the bytes | the number of the character | |
| `Map`, `Set` | the next entry that is not a gap | pointers to key and value in the entry | 0.7 to 1.1 ns with 99 % gaps (P9) |
| `Sequence<T>` | `step()`: `True` with an item, or `False` for the end; an error is `raises` | `take()` moves it out of the frame | 0.74 to 0.92 ns, by hand 0.66 to 0.71 (P11) |
| `AsyncSequence<T>` | `step()`: waits, item, end | the same | [suspension.md](suspension.md) |

An absent item is an item: the answer of `step` says that there is one, not its value.

**Leaving a loop over a sequence.** The sequence is a planned value of the loop. After the end or an error of its own it is given up. On every other way the item is released first and then the sequence is closed, once:

    var rows = numbers(3)
    try:
        while rows.step():
            var row = rows.take()
            if row == stop:
                row^.release()
                break                  # then rows.close()
            …
            row^.release()
    except failure:
        …

This ran with the address checker for the end, `break` and an error, with items that Mojo releases by itself (P11).

**`yield*`** is a loop over the inner sequence in the generator that passes each item on by a move. The inner sequence lies in the frame of the outer one.

## 8. Errors

Every function that can fail has `raises Failure`; `Program` knows which. Others have no `raises`, so their calls need no `try`. `Failure` has a text and a place in the source, such as `main.ts:3:9`. The text of a failure of the language is a constant, so raising it allocates nothing. No stack is recorded. `error.message` is a copy of the text.

**An error of a library.** A function of Mojo raises `Error` or a type of its own. The call is in a `try`, and the handler makes a `Failure` with the text that the error writes about itself at that moment. Both kinds ran (P16). If the type of the error cannot be written as a text, the text is the name of the type.

`start.mojo` catches what nobody caught, because `main` of Mojo can only raise `Error`. It prints the text to the error output and ends with the code 1.

**Written `try`.** `Protect` without a finalizer is `try` and `except`. With one, the way out is a number, because a finalizer can leave by itself, and because a sequence needs the same form:

    var way: UInt8 = 0                 # 0 the end, 1 an error, 2 return, …
    var pending: Optional[Failure] = None
    try:
        …                              # a way out sets `way` and leaves the block
    except failure:
        way = 1
        pending = failure^
    …                                  # the finalizer, once
    if way == 1: raise pending.unsafe_take()

There is this one form for all finalizers. A result is already in its slot when the finalizer runs.

## 9. Calls

| Input | Declared | At the call |
| --- | --- | --- |
| read | `x: T` | the place, or a value |
| read, and a loan of it can leave the call | `ref[wildcard for reading] x: T` ([values.md](values.md), section 3) | `lend(place)[]` |
| `mut<T>` | `mut x: T` | the place, `at[i]` for an element with the base taken once, `p[]` for a stored loan for change |
| `owned<T>` | `var x: T` | `x^`, or a new value |
| `Slice<T>`, `mut<Slice<T>>` | `x: Span[T, wildcard]` | a part, or the whole |

A result that is a loan is a `Pointer` with the access that the signature states. The caller counts every origin of the result as its source.

**Overlap.** Mojo may assume that a `mut` input overlaps with no other input, and with wildcards it does not check this. So `emit/grant` asks for the proof of `Program` for each such pair (rule G4) and reports a missing one as an error of the compiler.

A function that can start a task gets the loop as its first input. Mojo decides about inlining. An external function is called in the same way, after the conversions of its link ([libraries.md](libraries.md)).

## 10. Constants

A number, a truth value and a text are written in place. An array, a class or a union is a `comptime` value of its module. A constant array is put into static memory once, and a loan of it is a pointer to there. A filled array whose elements are mostly equal is written as `fill` with the changes. A constant of the source has its written name.

## 11. Example

    function total(rows: Slice<int32>, limit: int32): int32 {
        let sum: int32 = 0;
        for (const row of rows) {
            if (row === limit) throw new Error("limit");
            sum += row / 2;
        }
        return sum;
    }

becomes

    def total(rows: Span[Int32, ImmUnsafeAnyOrigin], limit: Int32) raises Failure -> Int32:
        var sum: Int32 = 0
        var i = 0
        while i < len(rows):
            var row = rows.unsafe_get(i)
            if row == limit:
                raise Failure("limit")
            sum += quotient(row, 2)
            i += 1
        return sum
