# 3. Loans and releases

Which form a loan has in Mojo, which rules this backend checks for it, and how the plan of releases in `Program` is written. Who may lend, and when something is released, is decided by the shared compiler.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/loan` | the form of each loan; which types contain a loan for reading or for change, also inside other types | whether a loan is allowed |
| `layout/release` | whether Mojo may release a type by itself | the order of releases, which is in `Program` |
| `emit/transfer` | `Move`, `Copy`, `Borrow`, `Write` | |
| `emit/place` | a place as an expression: field, element, arm, referent, payload | |
| `emit/grant` | the rules G1 to G7 in a finished body | what `Program` states |
| `emit/release` | lists of releases, the release function of a type | when a list applies |
| `emit/flags` | an owner that is there only on some ways | when the flag changes: `flags` in `Program` |
| `runtime/place` | the functions that make a loan, and those that take from a place that Mojo does not follow | |

## 2. The forms of a loan

| Form | Mojo | Reads | Changes |
| --- | --- | --- | --- |
| reference | an input `x: T` | the place | no |
| reference for change | an input `mut x: T` | the place | yes |
| reference that keeps the address | an input `ref[ImmUnsafeAnyOrigin] x: T` | the place | no |
| pointer | `Pointer[T, ImmUnsafeAnyOrigin]` | `p[]` | no. Mojo refuses it: "expression must be mutable" (P18). |
| pointer for change | `Pointer[T, MutUnsafeAnyOrigin]` | `p[]` | yes |
| view of a slice | `Span[T, ImmUnsafeAnyOrigin]`, `Span[T, MutUnsafeAnyOrigin]` | elements | as its origin says |
| pointer that can be missing | `Optional[Pointer[T, ImmUnsafeAnyOrigin]]`, 8 bytes | after a test | no |

**Why a wildcard.** The exact origins of Mojo refuse programs that the shared compiler has proved, such as `swap(row[i], row[j])`. The wildcard keeps every automatic value of the function alive as long as the pointer is used. Mojo otherwise frees a text after its last use, and with an untracked origin that is before the loan is read (P2).

**What the wildcard does not do.** The manual of Mojo says so, and it was tried (P18). Mojo no longer checks that two inputs do not overlap: `f(p[], p[])` with one input for change is accepted. It does not stop a move of the owner, and it proves nothing about a value after its function has returned. So the wildcard is allowed only under the rules of [section 5](#5-checks-of-loans).

**Structs that contain loans.** Mojo refuses a wildcard in a field: "struct fields cannot expose AnyOrigin in their type". So such a struct has a parameter: `r` if it contains loans for reading, `m` if it contains loans for change, both if it has both. All its uses give the wildcards:

    struct Env[r: ImmOrigin, m: MutOrigin]:
        var view: View[Self.r]
        var count: Pointer[Int32, Self.m]

    def run(mut env: Env[ImmUnsafeAnyOrigin, MutUnsafeAnyOrigin]) -> …

The lifetimes of all loans of a struct are thereby one, but reading and changing stay apart. `TypeContents` says for every closed type which of the two it contains. A loan of a constant has the origin `ImmStaticOrigin`, which a field can name.

**Interior origins.** Since 1.3.0 what Mojo's own library lends from inside a value, such as `Span(list)` or `Optional.value()`, has an origin that a change of the value ends. A statement such as `s = "0" + s` is refused. Generated code does not meet this: a value that a statement changes is first taken into a name ([part 4](04-functions.md#4-order-of-reading)), and loans that stay are made by `runtime/place`.

## 3. Which form a loan gets

| Where the loan is | Form |
| --- | --- |
| input for reading | reference |
| input for reading of a type that Mojo passes by value, if `LoanFlow` leads from it to a result, a slot, a field or a capture | reference that keeps the address. The call is `f(lend(place)[])`. |
| input for change | reference for change |
| slot that names a place whose way is fixed | none: every use is written as the place itself |
| any other slot | pointer |
| result of a function, field, capture, item of a list | pointer |
| slice, wherever it is | view |
| behind a function value or an interface value | pointer in the environment or the object |
| input of a library | what the library declares ([part 6](06-libraries.md#5-forms)) |

**Inputs of small types.** Mojo passes numbers, `Bool` and pointers by value if an input is declared `x: T`. The manual says so, and a pointer to such an input leads into a frame that is gone. The address checker did not notice it (P18). Structs of the output are always passed by address.

**A slot that names a place.** A temporary gets a loan and keeps it while it is there, so nothing can replace that place. If the way to the place has only fields and an input, the temporary has no variable. `x += 1` is such a loan in core, and `x += 1` in Mojo.

**Every other slot with a loan is a pointer, also a local variable of the program:**

    export function go(a: mut<int32>): void { let p: mut<int32> = a; p = 5; }

    def go(mut a: Int32):
        var p = lendmut(a)
        p[] = 5

It never gets a stronger loan than its type has. The slot of the source stays declared, and is not moved or replaced, until the last use of every loan that can refer to it (G3).

**A loan of a loan.** A place that holds a pointer is read through it, so a loan of `p` for the place that it refers to is the same pointer. Only a loan of the variable itself, such as `mut<borrow<T>>` inside an environment, is a pointer to a pointer.

**Function values and interface values** hide the type of what they point to. Their pointer is an address without a permission. The function behind it knows the type: the body of the closure gets each capture with the `use` of its `ClosureBuild`, and the function in a table gets the object with the access of its receiver.

## 4. Loans that can be missing

    function find(m: Map<string, Row>, k: string): borrow<Row | null, m> { return m.get(k); }

A `borrow<V | null>` is an `Optional` of a pointer to the `V`. So absence is seen without following the pointer, and there is one form for every way in which the loan is made:

| Source | Loan |
| --- | --- |
| a place of the type `V` | the pointer |
| a place of the type `V \| null` | the pointer to what is inside if there is something, else `None` |
| a place with a union that can be absent, `A \| B \| null` | the pointer to the union if its tag is not 0, else `None`. The struct is the same with and without absence ([part 2](02-values.md#4-absence-and-unions)). |
| a written `null` | `None` |
| `Find` with `misses`, as in `m.get(k)` | the pointer to the value of the entry, or `None` |

The test `=== null` is one of the `Optional`. After it the loan is a `borrow<V>`, which is the pointer itself.

`mut<V | null>` is something else: through it `null` can be stored. It is a pointer for change to the whole place. A loan for change that can be missing does not exist in the language.

## 5. Checks of loans

The shared compiler has proved that the loans of a program are right. Mojo checks nothing about pointers with a wildcard. So `emit/grant` checks that the output still keeps to the proof, for each finished body before it is printed. A violation is an internal error and never the fault of the program.

| | Rule | Checked against |
| --- | --- | --- |
| G1 | A loan is made only by a `Borrow` of core or by an operation that lends, with the access that it states, through `lend`, `lendmut`, `base` and `basemut` of the runtime. An input is a source only if it was passed by address. No other code of the output casts an origin or a mutability. | the rows of the tree: which intrinsics stand where |
| G2 | A loan is passed on with the same access or a weaker one: into a slot, a field, a capture, an input, a result, a table, a link. From change to reading there is `weaken`, and no function leads the other way. Mojo refuses it as well, because the types differ. | `Content` of the slot or field |
| G3 | Between the making of a loan and its last use, no statement moves, replaces, releases or gives up a source of it. A loan with several possible sources, such as the result of `pick(a, b)`, counts for all of them. | `LoanSources.of` and `lastUses`, in the final order of the statements |
| G4 | The loans of one call stay loans of this one call. The proof of the shared compiler that they do not overlap holds for the call and not for two operations whose order changes. So an operation that changes something is never written inside the inputs of another one that has a loan of it. | the operations that `emit/operand` has nested |
| G5 | The base of a container is evaluated once, and the elements are computed from it: `var at = basemut(row)`, then `swap(at[i], at[j])`. A second call that takes the whole container while the first element is lent is not written. | calls with two places in one container |
| G6 | No loan is stored in a frame across a suspension, except as [part 5](05-tasks-and-threads.md#2-the-frame) says for a temporary. | the fields of the frame |
| G7 | An untracked origin exists only inside the runtime, and there only for blocks whose end the runtime decides, and in the small closures for a library ([part 6](06-libraries.md#7-links-and-calls)). | the rows of the tree |

The check looks at the finished statements with everything that `emit/operand` has nested, and not at core. An operation can be written later than core has it, and only here this can be seen.

**What is not checked again.** Whether two places are different, whether a loan outlives its owner in the source, and what an input lends. These are proofs of the shared compiler.

**The address checker is not enough.** It reported nothing for a pointer to an input that was passed by value (P18). So the rules are checked for every body, and programs with loans run with `-O0`, `-O3` and the address checker in addition.

**Tried** (P18), each with `-O0`, `-O3`, and with the address checker at `-O1` and `-O3`, with equal results: two elements of one list exchanged; four parts of two splits changed in turn; the same place lent twice for reading, then changed; a view with two possible owners, returned and captured, used after the last mention of both owners; an owner whose release reads its view, after an error; a loan of an element of a temporary, made again after the frame was moved; a loan of a number that goes through two functions and comes back.

## 6. Moves, stores and exchange

| Operation | Output |
| --- | --- |
| `Move` of a variable | `x^` |
| `Move` out of a field, an element or a block | `x.field^` if Mojo follows it, else `take(place)` of the runtime |
| `Write`, first | `x = v` |
| `Write`, replacement of an automatic value | `x = v`. Mojo frees the old value. |
| `Write`, replacement of a planned value | the new value into a name, release of the old one, `x = v`. If the release fails, the new value is written and then the error goes on (P21). |
| `replace(place, value)` | `replace` of the runtime: the old value is the result |
| `exchange(i, j)` | [part 2](02-values.md#6-lists-and-slices) |

A place that was moved out and is filled again is followed by Mojo for variables and fields. For a place behind a pointer, `Program` proves that it is filled again before anybody reads it.

## 7. Releases

**What Mojo releases and what we do.**

| Group | Types | In Mojo |
| --- | --- | --- |
| nothing to do | numbers, `boolean`, loans, arrays and classes of these | a plain struct |
| automatic | text, lists, maps, `Shared` and boxes of values without a hook; classes, records, unions and arrays of these | `Movable`, with the destructor of Mojo |
| planned | everything whose release runs a function of the program, can fail, or releases a planned part; tasks, sequences, guards, function values and interface values that own something | `not Deinitable`, with a function `release` |

Mojo destroys a value after its last use and not at the end of the scope (P1). For the planned group the moment and the order are part of the language, so a destructor of Mojo would run too early. Nobody can see when the memory of a text is freed, so the automatic group is left to Mojo, which does it at the earliest moment.

For a planned type Mojo refuses a program that forgets a release or makes it twice, on every way: end, early return, loop, error (P1). So a mistake in the plan or in this backend is found by `mojo build`. The struct is declared `not Deinitable else "…"`, and the text names the type and says that it is a defect of the compiler.

**Lists.** The plan comes from `Program`. A list of releases is written at each way out of its scope: the end of the block, before `return`, `break` and `continue`, and in the handler of a failure. Releases of automatic values are left out.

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
- The list at the end of several ways is written once for each way. A list with more than four steps becomes a function of the module.
- A list belongs to an edge of an operation: `completed`, `failed`, `closed`, `left`, `released`, and `yes`, `no`, `ended` for those that branch. `emit/release` takes it from the edge and never works it out.
- **A result that nobody gets.** If a release fails on the way of a `return`, the caller gets the error, and the result that is already stored has to be released. The exit `(return, released)` has a list of its own for this. It is written in the `except` around the releases of the scopes that are left: first the rest of these releases, then this list, then the error goes on. Its flag is cleared with the release. The result is a planned value or lies in `MaybeUninit` storage, so Mojo does not end it earlier.

**Flags.** An owner that is there only on some ways is kept in `MaybeUninit` storage beside a `Bool`. The facts `flags` say when the `Bool` changes. A release reads it. At the end of the scope the storage is given up with `unsafe_forget`, so Mojo still checks that it is not forgotten (P1). For automatic values no flag is needed, because Mojo frees them on each way.

**The release function of a type** follows `Cleanup`: the hook with a loan of the whole value, then the parts in their order. It is `def release(deinit self)`, so Mojo checks that every planned part is released exactly once. For a union it is one branch for each arm that has something to release.

**In storage that Mojo does not follow**, such as the frame of a task or a block, automatic values need a release from us as well ([part 5](05-tasks-and-threads.md#6-closing)).

## 8. Releases that fail

A release that can fail has its own `try`. The rest of the list runs, and a new error takes the place of the one that was on its way. If the body fails with E and the releases then throw A and B, each release runs once and B goes on. The same holds for a list, for closing a frame and for a chain. It ran in all three (P19, P21).

## 9. Deep structures

A type can contain itself through a `@reference` class, and `TypeContents.group` names these types. Whether the language promises that a chain of any length can be released is open: [HLD, section 7](../HLD.md#7-open-decisions). Nothing here is decided before that. The two forms are:

| | List of pending work | Calls |
| --- | --- | --- |
| how | The release function of a type of the group pushes an entry for each part of the same group: the object, and the part that comes next. A loop takes the last entry. The last part is a tail and needs no entry that stays. | the release function of a part is called |
| stack | bounded | as deep as the structure |
| memory | an entry for each part that waits: 19 for a tree of 524,287 nodes, 1 for a chain through the last part, a million for one through the first (P19) | none |
| time for each node | 23 to 26 ns (P19) | 24 ns (P19) |

Order of hooks and parts, "exactly once" and the rule for errors are those of `Cleanup` in both. The place for the list would be `emit/release` and `runtime/block`, and no other part of the design depends on the answer.

## 10. What the platform releases by itself

- Texts, lists of automatic values, `Dict` and other types of Mojo's library: by their destructors, after the last use.
- Structs of the automatic group: by the destructor that Mojo makes for their fields.
- Everything else is released by the plan. Mojo has no collector and no finalizer that could do more.

## 11. Tests

| Proof | Group |
| --- | --- |
| one body for each rule G1 to G7 that breaks it, made by hand from rows, and the check refuses it | output |
| a loan for change in a local, passed on, and stored in a class; the caller sees the change | programs |
| a number whose loan is returned through two functions | programs |
| `borrow<V \| null>` from every source of section 4 | programs |
| the order of releases on every way out, against the trace that the specification gives, and no block that is left | programs |
| E in the body, A and B in two releases: in a function, in a chain, in a frame that is closed, and in a replacement whose new value has to be in its place | programs |
| each shared program with every operand in a name: the trace is the same | cases |
