# Values

Covers `src/layout` and the files of `src/runtime`. `layout` decides once for the whole program how each closed type is represented. `emit` asks it.

## 1. Files of `layout`

| File | Owns | Excludes |
| --- | --- | --- |
| type | the type of Mojo for each closed type | |
| class | fields in their order, traits, the byte in a class without fields | functions of the struct |
| union | when a union is `Optional`, when it has a tag; the tag of each arm; the number of words | tests as code |
| automatic | whether Mojo may release a type by itself; whether it can be copied bit by bit | the order of releases, which is in `Program` |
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
| a type of a Mojo library | that type | the same |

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

**Fixed arrays** are in place, as the language says. An array of planned owners is kept in a `Slot` and released element by element, the last one first (P9). A very large array in a local variable can exhaust the stack. The representation does not change for that, because the language promises the place. The documentation says that a list is the form for large data.

**Text.** Copying a long text costs 3.2 ns for the count, a constant text nothing (P10). Texts are passed by reference, and the last use moves. Two functions of Mojo do not follow the rules of part 18, so the runtime has its own (P4): `lower` makes `ασ` of `ΑΣ`, where Unicode has `ας`, and `strip` leaves white space outside ASCII.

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

**Shared.** One block: strong count, weak count, value. The value is released when the last owner leaves, the block when the last `Weak` leaves. An atomic step up and down costs 3.3 ns (P10). So `layout/counts` uses plain counts for a value that cannot leave its thread, which the shared compiler should say (S5). `ArcPointer` has only atomic counts.

**Mutex.** One word with the number of the thread that has the lock. Taking and giving costs 3.6 ns, and a second attempt of the same thread is noticed at once and gives the failure of the language (P15). A thread that has to wait tries for a short time and then sleeps.

## 3. Loans in types

A reference of Mojo is enough for inputs. It is written and read like a variable. Two inputs that Mojo cannot tell apart, such as `a[0]` and `a[1]`, are refused by Mojo although our checker has proved them different (P2). So a place that contains an element is written with a function of the runtime whose result has the wildcard origin:

    swap(at(row, i), at(row, j))

Everywhere else a loan is a `Pointer[T, MutUnsafeAnyOrigin]`: in a local slot, a field, a capture, a result.

**Why the wildcard.** It keeps every value of the function alive as long as the pointer is used, and it is accepted for every place. Mojo frees a list or a text after its last use. With an untracked origin that is before the loan is read (P2). The effect of the wildcard is only that automatic values are freed a little later.

**Structs.** Mojo refuses the wildcard in a field: "struct fields cannot expose AnyOrigin in their type". So a struct that contains a loan has one parameter for it, and all its uses give the wildcard:

    struct Cursor[o: MutOrigin]:
        var row: Pointer[Row, Self.o]

    def first(cursor: Cursor[MutUnsafeAnyOrigin]) -> …

One parameter is enough for all loans of a struct, and it is passed on to the structs inside. Functions and interface values contain a loan in this sense, because their environment or object can be one. `layout/loan` needs this fact for every closed type (S5).

**No aliasing.** Mojo may assume that two `mut` inputs do not overlap. Our checker guarantees it: a loan for change is the only access to its place while it lives.

**Two halves** of a split are two `Span` with the wildcard. Both can be changed in one call (P2).

## 4. Function values

Two pointers: the environment, and a function that gets the environment as its first input.

- A function of the program as a value has an empty environment.
- **Environment in the frame**, if the closure does not outlive its function: a struct in a local variable, no block.
- **Environment on the heap** otherwise. The block begins with the function that releases it. It has one owner, and the plan says when it is released.
- Which of the two it is should be a fact in `Program` (S4). Without it, every closure that is stored or returned needs a block.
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
| place | `at(list, i)`, `at(array, i)`, `part(…)`: places with the wildcard origin | |
| number | division and remainder toward zero, remainder of floats, conversions with a check, checked arithmetic, shifts | failure |
| numbertext | text of each number type, `parse` | |
| text | compare, find, split, join, trim, upper and lower, counts, bytes, characters | failure |
| position | `Position` and its functions | text, failure |
| list | remove, resize, release of a list of planned elements | failure, slot |
| slice | checked part, split | failure |
| map | `OrderedMap`, used by `Map` and `Set`, with its cursor | list, failure |
| function | function values, the head of an environment on the heap | block |
| shared | `Shared`, `Weak`, with atomic or plain counts | block |
| atomic | the operations for each type | |
| mutex | lock, guard, the failure if the owner locks again | atomic, failure |
| task | `Task`, `Sequence` and `AsyncSequence` in a block; `Wake`; `Pending`, a result that native code gives later | block, slot, failure |
| unknown | `Unknown` and its questions | numbertext |

Not in the runtime: files, output, time, starting a thread. A program gets them from a library.
