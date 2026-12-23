# Values

Covers `src/layout` and the files of `src/runtime`. `layout` decides once for the whole program how each closed type is represented. `emit` asks it.

## 1. Files of `layout`

| File | Owns | Excludes |
| --- | --- | --- |
| type | the type of Mojo for each closed type | |
| class | fields in their order, traits, the byte in a class of the program without fields | functions of the struct |
| union | when a union is `Optional`, when it has a tag; the tag of each arm; the number of words | tests as code |
| automatic | whether Mojo may release a type by itself; whether its form can be copied bit by bit, if `Program` allows the copy at all | the order of releases, which is in `Program` |
| loan | which types contain a loan, also inside other types | whether a loan is allowed |
| box | classes and frames that contain themselves, and at which field the pointer is | |
| environment | for each closure whether its environment stays in the frame | the captures, which are in `Program` |
| suspended | for each slot with a task or a sequence whether its frame lies in place or in a block | the steps |
| table | for each class and interface the table of functions | the functions |
| counts | atomic or plain counts for each `Shared` | whether a value may go to another thread |
| layout | the answers of all of them | |

## 2. Each type

| Tsonic | Mojo | By hand |
| --- | --- | --- |
| `int8` … `uint64`, `float32`, `float64` | `Int8` … `UInt64`, `Float32`, `Float64` | the same |
| `boolean` | `Bool` | the same |
| `Index<N>` | `UInt32` | the same |
| `string` | `String`: UTF-8, 24 bytes in place, long texts shared with an atomic count | the same |
| `Position` | a struct with a `String` and an `Int`; the `Int` alone where `Program` says that the text is known | an `Int` |
| class, also with `@reference` | a struct in place | the same |
| `T[N]` | `Array[T, N]` in place | the same |
| `T[]` | `List[T]` | the same |
| `Slice<T>` | `Span[T, wildcard]` | `Span[T, origin]` |
| `Map<K, V>`, `Set<K>` | `OrderedMap[K, V]` of the runtime | `Dict[K, V]` |
| `T \| null` | `Optional[T]` | the same |
| other unions | a struct with words and a tag | `Variant` |
| function | two pointers: environment and code | a parameter with a closure type, or the same |
| interface | two pointers: object and table | a trait as a parameter, or the same |
| loan as an input | a reference | the same |
| loan in a value or as a result | `Pointer[T, wildcard]` | `Pointer[T, origin]` |
| `Shared<T>`, `Weak<T>` | a pointer to a block with two counts and the value | `ArcPointer[T]` |
| `Atomic<T>` | `Atomic[T]` | the same |
| `Mutex<T>`, guard | the thread that has the lock beside the value; a pointer to it | the same |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | [suspension.md](suspension.md) | an iterator struct |
| `Error` | `Failure` | `Error` |
| `Unknown` | a struct of the runtime with a tag | |
| a type of a Mojo library | that type. It has no visible fields in Tsonic, which says nothing about its contents. | the same |

**A class** has its fields in the written order. An object of a `@reference` class is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move. A class without fields has one byte, because otherwise two objects could have the same address.

**A class that contains itself** is possible only through a `@reference` class, as in `class Node { next: Node | null }`. The field that closes the circle is a pointer to a block with one owner, called `Box`. `layout/box` goes through the types in their order and puts the pointer at the first field that leads back. No other field has one. By hand it would be `OwnedPointer`, with the same block. `Optional` does not know that the pointer of our `Box` is never empty and would take 16 bytes (P9). So `Node | null` is a box whose pointer can be empty, with 8 bytes.

**Absence.** `Optional[T]` keeps absence inside the value for `String`, `List`, `Span` and pointers, so `string | null` has 24 bytes like `string`. `int32 | null` has 8 bytes. `null` inside `null` cannot exist in Tsonic. `Unknown | null` is an `Optional` of our struct, so the two empty states stay apart.

**Other unions.**

    struct Shape(Movable, not Deinitable):
        var words: Array[UInt64, 3]      # the largest arm, aligned to 8 bytes
        var tag: UInt8

The runtime has functions for a pointer to an arm, for taking the arm out, and for giving up the storage. Absence is one more tag. Why not the other forms:
- `union` and `enum` of Mojo 1.3.0: an arm that cannot be copied cannot be moved out (P9).
- `Variant` has the same size, 32 bytes for `String | int32`. But it chooses the arm by its type and offers no test for several arms at once, and its tag cannot be mapped when a union gets wider.

The tag is the position of the arm in its union. `Widen` between two unions copies the words and maps the tag.

**Copying after a test.** The `Copy` operation may name the entire
union even though `is` excluded one or more arms. Keep the tag and
representation of that whole union. `layout/union.ts` uses the closed
arm's explicit-copy capability from the shared compiler
([S13](shared-compiler.md)). `layout/automatic.ts` determines the cost of
a permitted copy. `emit/union.ts` and the struct's copy function use the
same arm table.

- Emit a copy path only for arms with an available copy. A class containing
  a mutable loan has no such path. Keep the arm in construction, widening,
  move and release. A tag reaching no valid copy path is an invariant
  failure before any read of a payload. Never use the source as a fallback.
- For a permitted arm, read the active payload by its own type, make an
  independent value and publish the tag after initialization. Preserve
  read loans as loans, including a loan to a list. Copy owned fields by
  their own operations and retain shared ownership where required.
  Keep the source live. Never use a transfer of its words as a copy of
  owned storage that needs a helper.
- An optional value uses its presence test. The absence path touches no
  payload. A generated helper for a narrowed union does not confer the
  Mojo `Copyable` trait on the union or its members.

**Required cases.** Copy a union after excluding a class with a list,
then after excluding a class with a mutable loan and a changed counter.
Repeat with another record around the excluded value. There must be no
copy helper for the excluded member. Next copy a surviving `Copyable`
class with a read loan to a list and an owned counter at zero. Increment
only the copy. Both views still read the list, and
`100 * original.count + copied.count` is 1. Check the tag through
widening and balance each additional `Shared` owner with one release.
Exercise both the automatic and explicit release paths under the native
ownership checks.

**Deep structures.** A release that calls itself needs a stack as deep as the structure. If a type can contain itself, the runtime keeps a list of pending work instead: an entry is an object and the part that comes next. The last part is a tail and needs no entry that stays. Order of hooks and fields and "exactly once" are those of `Cleanup`. An error does not stop the list: every release runs once, and a new error takes the place of the one that was on its way (part 0, section 5). So the last one goes on. Tried with a tree of 524,287 nodes with a hook and work after each child, and with chains of a million (P19): the same order and the same last error as with calls, 23 to 26 ns for each node against 24 ns, a list of 19 entries for the tree, 1 for a chain through the last part, a million for one through the first. Whether the language promises this is S9.

**Fixed arrays** are in place, as the language says. An array of planned owners is kept in a `Slot` and released element by element, the last one first (P9). A very large array in a local variable can exhaust the stack. The representation does not change for that, because the language promises the place. The documentation says that a list is the form for large data.

**Text.** Copying a long text costs 3.2 ns for the count, a constant text nothing (P10). Texts are passed by reference, and the last use moves. `lower` of Mojo makes `ασ` of `ΑΣ`, where Unicode has `ας`, and `strip` leaves white space outside ASCII (P4). So `trim`, `upper` and `lower` are functions of the runtime with tables of one fixed version of Unicode: White_Space, which includes U+0085 and not U+FEFF, and the full default case conversion with the final sigma.

**Numbers as text** follow JavaScript's notation: `1e+21`, `100000000000000000000`, `1e-7`, `100`. Mojo finds the same shortest digits and writes them as `1e+21`, `1e+20`, `1e-07`, `100.0` (P4). `numbertext` takes the digits and writes the notation itself.

**Maps.** `Dict` of Mojo keeps the order also after removals (P9). A map of our own is still proposed, because of its cost with gaps:

| 100,000 texts as keys, ns per entry | `Dict` | own |
| --- | ---: | ---: |
| add | 54 to 116 | 75 to 84 |
| find | 20 to 35 | 15 |
| remove 99 of 100 | 13 to 36 | 23 |
| loop over the 1,000 that are left | 59 to 62 | 0.7 to 1.1 |
| add one and remove the oldest, 10 in the map | 40 | 13 |

`Dict` does not close its gaps when most entries are gone, and part 18 requires that they are closed when there are too many. Its `[k] = v` and `clear` also need values that Mojo can release by itself. Our map is a list of entries and a table of positions, about 200 lines.

**Shared.** One block: strong count, weak count, value. The step to zero comes first and closes `upgrade`: it adds an owner only if the count is not zero, in one step with the test. Then the cleanup of the value begins, once. An `upgrade` from inside this cleanup gives `null`. All strong owners together hold one weak count, which is given up after the cleanup. So the block lives through it, also if the last explicit `Weak` is inside the value and goes away there. Tried, also with an upgrade on another thread (P23). An atomic step up and down costs 3.3 ns (P10). The counts are atomic, unless `Program` proves for the whole program that no owner of this block leaves its thread (S5). That a type is not `Sendable` is no such proof. `ArcPointer` has only atomic counts.

**Mutex.** One word with the number of the thread that has the lock. Taking and giving costs 3.6 ns, and a second attempt of the same thread is noticed at once and gives the failure of the language (P15). A thread that has to wait tries for a short time and then sleeps.

## 3. Loans in types

A reference of Mojo is enough for inputs. It is written and read like a variable. Everywhere else, in a slot, a field, a capture or a result, a loan is a `Pointer` with a wildcard origin:

| Loan | Origin | Mojo allows |
| --- | --- | --- |
| for reading | `ImmUnsafeAnyOrigin` | reading. A write is refused: "expression must be mutable" (P18). |
| for change | `MutUnsafeAnyOrigin` | reading and writing |

**Inputs of small types.** Mojo passes numbers, `Bool` and pointers by value if an input is declared `x: T`. The manual says so, and a pointer to such an input leads into a frame that is gone (P18). The address checker did not notice it. So an input for reading whose loan can leave the call, in a result or a capture, is declared `ref[ImmUnsafeAnyOrigin] x: T` and called with `lend(place)[]`. This keeps the address. `lend` has a `ref` input itself. Our own structs are always passed by address.

**Why a wildcard.** The exact origins of Mojo refuse programs that our checker has proved, such as `swap(row[i], row[j])`. The wildcard keeps every automatic value of the function alive as long as the pointer is used. Mojo otherwise frees a text after its last use, and with an untracked origin that is before the loan is read (P2).

**What the wildcard does not do.** Mojo's manual says so, and it was tried (P18): Mojo no longer checks that two inputs do not overlap; `f(p[], p[])` with one input for change is accepted. It does not stop a move of the owner, and it proves nothing about a value after its function has returned. So the wildcard is allowed only under a rule that this backend checks itself.

**The rule.** `emit/grant` checks it for each finished body, before printing. A violation is an error of the compiler and not of the program.

| | Rule |
| --- | --- |
| G1 | A loan is made only by a `Borrow` of core, with the access that it states, through the functions `lend`, `lendmut`, `base` and `basemut` of the runtime. An input is a source only if it was passed by address. No other code of the output casts an origin or a mutability. |
| G2 | A loan is passed on with the same access or a weaker one: into a slot, a field, a capture, an input, a result, a table, a link. From change to reading there is `weaken`. There is no function for the other direction. Mojo refuses it as well, because the types differ. |
| G3 | Between the making of a loan and its last use, no statement moves, replaces, releases or gives up a source of it. This is asked of the statements in their final order, because `emit/operand` can write an operation later than core has it. A loan with several possible sources, such as the result of `pick(a, b)`, counts for all of them. |
| G4 | Two loans in one call, of which one is for change, have a proof in `Program` about what they refer to: different places of owners, different known elements, or two halves of one split and parts of them. That the two loans are in two different slots or fields proves nothing: both can refer to the same place. |
| G5 | The base of a container is evaluated once. The elements are computed from it: `var at = basemut(row)`, then `swap(at[i], at[j])`. A second call that takes the whole container while the first element is lent is not written. |
| G6 | No loan is stored across a suspension ([suspension.md](suspension.md), section 1). |
| G7 | An untracked origin exists only inside the runtime, and there only for blocks whose end the runtime decides. |

The check looks at the finished statements, in their final order and with everything that `emit/operand` nested, and not at core. `Program` gives the facts for G2 to G4 (S3). The backend does not prove them again.

**Structs.** Mojo refuses a wildcard in a field: "struct fields cannot expose AnyOrigin in their type". So a struct that contains loans has a parameter for them: `r` if it contains loans for reading, `m` if it contains loans for change, both if it has both. All its uses give the two wildcards:

    struct Env[r: ImmOrigin, m: MutOrigin]:
        var view: View[Self.r]
        var count: Pointer[Int32, Self.m]

    def run(mut env: Env[ImmUnsafeAnyOrigin, MutUnsafeAnyOrigin]) -> …

The lifetimes of all loans of a struct are thereby one, but reading and changing stay apart. `layout/loan` needs for every closed type which of the two it contains (S5).

**Function values and interface values** hide the type of what they point to. Their pointer is an address without a permission. The function behind it knows the type: the body of the closure gets each capture with the `use` of its `ClosureBuild`, and the function in a table gets the object with the access of its receiver.

**Tried** (P18), each with `-O0`, `-O3`, and with the address checker at `-O1` and `-O3`, with equal results: two elements of one list exchanged; four parts of two splits changed in turn; the same place lent twice for reading, then changed; a view with two possible owners, returned and captured, used after the last mention of both owners; an owner whose release reads its view, after an error; a loan of an element of a temporary, made again after the frame was moved; a loan of a number that goes through two functions and comes back.

## 4. Function values

Two pointers: the environment, and a function that gets the environment as its first input.

- A function of the program as a value has an empty environment.
- **Environment in the frame**, if the closure does not outlive its function: a struct in a local variable, no block.
- **Environment on the heap** otherwise. The block begins with the function that releases it. It has one owner, and the plan says when it is released.
- `Program` says which of the two it is (S4).
- A call costs 1.1 ns, and 0.2 ns if Mojo can inline the function that takes the closure (P8). `ValueTarget.known` in `Program` names the only function that can be called, if there is one. Then the call is written directly.

By hand one would write a parameter `[F: def(Int32) -> Int32]`, which costs nothing at run time and makes a copy of the function for each closure. A Tsonic program that wants this uses an interface as a bound of a type parameter.

## 5. Interface values

Two pointers: the object, and a table of functions that exists once for each class and interface, in static memory (P9).

    value.table[].draw(value.object, 3)

If the value owns its object, the object is in a block, and `release` in the table releases object and block. If it has a loan, the pointer goes to the place and nothing is released. An interface as a bound of a type parameter needs none of this, because the instance is closed and calls the function directly.

## 6. What Mojo releases

| Group | Types | In Mojo |
| --- | --- | --- |
| nothing to do | numbers, `boolean`, loans, arrays and classes of these | a plain struct |
| automatic | text, lists, maps, `Shared` and boxes of values without a hook; classes, unions and arrays of these | `Movable`, with a destructor |
| planned | everything whose release runs a function of the program, can fail, or releases a planned part; tasks, sequences, guards, function values and interface values that own something | `not Deinitable`, with a function `release` |

**Why two groups.** The time when the memory of a text is freed cannot be seen by a program, and Mojo does it at the earliest moment. For the planned group the moment and the order are part of the language.

Automatic values need a release from us in one case: where they are in storage that Mojo does not follow, such as the frame of a task (S2).

## 7. Other features that need no form of their own

- **`comptime` values and static parameters** are finished in the shared compiler. An instance has the value, so `int32[N]` is `Array[Int32, 4]` here. Only a static parameter of a library is written as a parameter of Mojo (section 4 of [libraries.md](libraries.md)).
- **`Movable`** is the trait `Movable`, which every struct has. **`Copyable`** becomes a copy function of ours and not the trait, so Mojo never copies without an operation in core. **`Sendable`** and **`Shareable`** are proved by the shared compiler. Mojo has no such traits, and nothing is written.
- **`Atomic`**: `load` and `store` are sequentially consistent, which is the default of Mojo. Only the counts of `Shared` use weaker orders.
- **`Unknown`** is made by `Unknown.from(x)`. No type of a Mojo library becomes one by itself, because Mojo has no type for "any object". The questions of part 15, section 6 are functions of the runtime.

## 8. Runtime

Every file has its own tests in Mojo and knows no type of a program. Functions that depend on a type get it as a parameter.

| File | Contents | Needs |
| --- | --- | --- |
| failure | `Failure`: text, kind, place in the source; the functions that raise the failures of the language | |
| block | `Box`: a block with one owner; allocate, take, free | |
| slot | storage without a value: write, take, pointer to the value, give up | |
| place | `lend`, `lendmut`, `base`, `basemut`, `weaken`: the only functions that make a loan | |
| number | division and remainder toward zero, remainder of floats, conversions with a check, checked arithmetic, shifts | failure |
| numbertext | text of each number type, `parse` | |
| text | compare, find, split, join (also with numbers as parts), trim, upper and lower, counts, bytes, characters | failure |
| position | `Position` and its functions | text, failure |
| list | remove, resize, release of a list of planned elements | failure, slot |
| slice | checked part, split | failure |
| map | `OrderedMap`, used by `Map` and `Set`, with its cursor | list, failure |
| function | function values, the head of an environment on the heap | block |
| shared | `Shared`, `Weak`, with atomic or plain counts | block |
| atomic | the operations for each type | |
| mutex | lock, guard, the failure if the owner locks again | atomic, failure |
| loop | `Loop`, `Token`, the inbox, `Sender` for native code | block |
| task | `Task`, `Sequence` and `AsyncSequence` in a block, `Pending` | loop, slot, failure |
| unknown | `Unknown` and its questions | numbertext |

Not in the runtime: files, output, time, starting a thread. A program gets them from a library.
