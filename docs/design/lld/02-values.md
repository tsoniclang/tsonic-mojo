# 2. Values

How each closed type is represented in Mojo. `layout` decides it once for the whole program, and `emit` asks it. Loans in values are in [part 3](03-loans-and-releases.md), function values and interface values in [part 4](04-functions.md), tasks and sequences in [part 5](05-tasks-and-threads.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `layout/shape` | the type of Mojo for each closed type | |
| `layout/class` | fields of a class or a record in their order, traits, the byte of a class without fields | functions of the struct |
| `layout/union` | when a union is `Optional`, when it has a tag; the tag of each arm; the number of words | tests as code |
| `layout/box` | classes and frames that contain themselves, and at which field the pointer is | |
| `layout/counts` | atomic or plain counts for each `Shared` | whether a value may go to another thread |
| `layout/layout` | the answers of all files of the folder | |
| `emit/struct` | the struct of a class, a record or a union with its functions | layouts |
| `emit/build`, `emit/array`, `emit/constant` | making objects, arrays and constants | |
| `emit/union` | tests of an arm, `Widen`, the copy of a union | |
| `emit/list`, `emit/map`, `emit/text`, `emit/unknown`, `emit/shared` | the operations of each type as calls | how they work |
| `runtime/list`, `slice`, `map`, `text`, `position`, `number_text`, `unicode`, `shared`, `mutex`, `unknown`, `block` | how they work | types of a program |

## 2. The form of each type

| Tsonic | Mojo | By hand |
| --- | --- | --- |
| `int8` … `uint64`, `float32`, `float64` | `Int8` … `UInt64`, `Float32`, `Float64` | the same |
| `boolean` | `Bool` | the same |
| `Index<N>` | `UInt32` | the same |
| `string` | `String`: UTF-8, 24 bytes in place, long texts shared with an atomic count | the same |
| `Position` | a struct with a `String` and an `Int` | an `Int` |
| class, also with `@reference`; record | a struct in place | the same |
| `T[N]` | `Array[T, N]` in place | the same |
| `T[]` | `List[T]` | the same |
| `Slice<T>` | `Span[T, wildcard]` | `Span[T, origin]` |
| `Map<K, V>`, `Set<K>` | `OrderedMap[K, V]` of the runtime | `Dict[K, V]`, `Set[K]` |
| `T \| null` | `Optional[T]` | the same |
| other unions | a struct with words and a tag | `Variant` |
| function | two pointers: environment and code. A loan for reading has the same two and owns nothing. | a parameter with a closure type, or the same |
| interface | two pointers: object and table. A loan for reading has the same two and owns nothing. | a trait as a parameter, or the same |
| `null` alone | `NoneType`. A slot of this type has no variable. | the same |
| `void`, `never` as a result | no result. A call that gives `never` ends its block. | the same |
| loan for reading of a number, a truth value, or a union of only these | the value | the same |
| loan for reading of another union | the union of the loans of its arms ([part 3](03-loans-and-releases.md#4-loans-of-unions)) | a reference |
| any other loan as an input | a reference | the same |
| any other loan in a value or as a result | `Pointer[T, wildcard]` | `Pointer[T, origin]` |
| `Shared<T>`, `Weak<T>` | a pointer to a block with two counts and the value | `ArcPointer[T]` |
| `Atomic<T>` | `Atomic[T]` | the same |
| `Mutex<T>`, guard | the thread that has the lock beside the value; a pointer to it | the same |
| `Task<T>`, `Sequence<T>`, `AsyncSequence<T>` | a frame in place, or a pointer to its block. The frame of a `Task<void>` has no field for a result. | an iterator struct |
| `RegExp`, `Match` | structs of the runtime ([part 4](04-functions.md#13-regular-expressions)) | |
| `Error` | `Failure`: text, place in the source | `Error` |
| `Unknown` | a struct of the runtime with a tag | |
| a type of a Mojo library | that type. It has no visible fields in Tsonic, which says nothing about its contents. | the same |

There is one struct or function for each closed instance, and no parameters of Mojo except for origins. Mojo makes one copy for each instance of a parameter too. With 800 functions the closed form took 12.8 s and 252 KB, one function with a parameter 12.0 s and 137 KB (P12).

## 3. Classes and records

- **Fields** have the written order in a class. In a record they have the order of `RecordLayout`, which is sorted by name.
- **A record** is a struct like a class. One closed record type has one struct, whatever modules use it, and it stands in `tsonic_types.mojo`. Two records of the same type are therefore the same type in Mojo.
- **An object of a `@reference` class** is in place too: it has one owner, a move carries it to the new place, and two loans refer to the same object if their addresses are equal. While a loan exists the object cannot move.
- **A class without fields** has one byte, because otherwise two objects could have the same address.
- **Construction.** A constructor of the program is an `__init__` of the struct, and its body assigns `self.x` one by one. Mojo follows which are filled, also if the constructor fails between two of them (P9). Outside of `__init__` Mojo refuses a struct whose fields are filled one by one. In core this happens only for a written record and for an object without a constructor, and there nothing stands between the writes. So `Begin`, its writes and `Complete` become one call of the constructor that takes every field by name: `Point(x=1, y=2)`.
- **Several constructors.** Each is an instance with its own number. Mojo chooses an `__init__` by the types and the names of its inputs, and two of ours can have equal inputs in Mojo: two enums, or a loan and a copy of a number. So the first one is `__init__(out self, …)`, and every further one gets a first input that only names it: `__init__(out self, _: Which[1], …)`, called as `Point(Which[1](), …)`. `Which` has no fields and costs nothing. Two methods or static functions with one name are functions of the module with a number in their name, like every other pair of functions.

**A class that contains itself** is possible only through a `@reference` class, as in `class Node { next: Node | null }`. The field that closes the circle is a pointer to a block with one owner, called `Box`. `layout/box` goes through the types in their order and puts the pointer at the first field that leads back (`TypeContents.group`, which is about storage). No other field has one. By hand it would be `OwnedPointer`, with the same block. `Optional` does not know that the pointer of a `Box` is never empty and would take 16 bytes (P9). So `Node | null` is a box whose pointer can be empty, with 8 bytes.

## 4. Absence and unions

**Absence.** `Optional[T]` keeps absence inside the value for `String`, `List`, `Span` and pointers, so `string | null` has 24 bytes like `string`. `int32 | null` has 8 bytes. `null` inside `null` cannot exist in Tsonic. `Unknown | null` is an `Optional` of the struct for `Unknown`, so the two empty states stay apart.

**Other unions.**

    struct Union_1(Movable, not Deinitable):
        var words: Array[UInt64, 3]      # the largest arm, aligned to 8 bytes
        var tag: UInt32

- **The tag** is 0 for absence. Otherwise it is a number that belongs to the type of the arm in the whole program, so it stays the same when a value goes into a wider union. `A | B` and `A | B | null` have one struct.
- The tag is a `UInt32` for every union. The words are aligned to 8 bytes, so a smaller number would save nothing.
- The runtime has functions for a pointer to an arm, for taking the arm out, and for giving up the storage.
- `Widen` of an owned value moves the words and the tag into the struct of the destination, and from `T | null` it writes the tag of `T` or 0. After a test the destination can have fewer arms, also only `T | null`. If the form is the same, it is nothing. `Widen` of a loan is in [part 3](03-loans-and-releases.md#4-loans-of-unions).
- A union of only numbers and truth values has the trait `ImplicitlyCopyable`, because its bits are the whole value.
- **A test** is `x is not None` or a comparison of the tag. A test with several arms, such as `has<{ name: string }>(x)`, compares the tag with each of them, or with the first and the last if they follow each other.

| Other form | Why it is not used |
| --- | --- |
| `Variant` of Mojo | It has the same size, 32 bytes for `String \| int32` (P9). But it chooses the arm by its type, offers no test for several arms at once, and its tag is the position in its own list of types, so it changes when a union gets wider. |
| `union` and `enum` of Mojo 1.3.0 | An arm that cannot be copied cannot be moved out (P9). The release notes of 1.3.0 call the layout of a `union` unstable. |

**A field that several members have** (`SharedStep`) is one branch on the tag for each read or for each loan, and the loan then has the address of the field. If all members that are left have the field at the same address, the branches are equal and the optimizer of Mojo can join them. Our code does not compute offsets for this.

**Copying after a test.** A `Copy` can name the whole union although `is` has excluded some arms. The tag and the form of the whole union stay.

- Only an arm for which `program.copies(arm)` says yes has a path in the copy function. A class with a loan for change has none. A tag that reaches no path is an internal error before anything of the arm is read. The source is never used instead.
- For a permitted arm the active payload is read by its own type, an independent value is made, and the tag is written after that. Loans for reading stay loans, also a loan of a list. Owned fields are copied by their own operations, and `Shared` gets one more owner. The words of an owned value are never copied as bits if its copy needs a function.
- For an `Optional` the test comes first, and absence touches no payload.

## 5. Fixed arrays

`T[N]` is `Array[T, N]` in place, as the language says. A very large array in a local variable can exhaust the stack. The form does not change for that, because the language promises the place, and the handbook says that a list is the form for large data.

- `ArrayBuild` is a list of its elements. `ArrayFill` is `Array[T, N](fill=…)` for numbers and truth values, else `Array[T, N](fill_with=…)` with a function that makes the zero value. `fill` needs elements that can be copied, and those of `(A | null)[3]` cannot (P30).
- An array of planned owners is `MaybeUninit` storage that is released element by element, the last one first (P9).
- An index of the type `Index<N>` needs no check.
- `length` is a constant, and `exchange(i, j)` is that of [section 6](#6-lists-and-slices).

## 6. Lists and slices

A list is `List[T]` of Mojo and a slice is a `Span[T, wildcard]`: a pointer and a count. A list of planned owners is the same `List`, and its release goes through the runtime, because Mojo must not free its elements.

| Operation | Output |
| --- | --- |
| `count` | `len(list)` |
| `add`, `reserve` | `append`, `reserve` |
| `insert(i, x)` | the check `i <= count`, then `insert`. If the check fails, `x` is released and nothing has moved. |
| append of a `Slice<T>` | `reserve` once with the third input, the places that are still needed, then a copy of each element |
| append of an owned list or array | the same `reserve`, then each element is moved. For a list without planned elements this is `extend` of Mojo. |
| a literal with `...`, such as `[a, ...b, c]` | an empty list or one of the first elements, then the operations above in the written order |
| `pop` | `None` if it is empty, else `pop()` |
| `remove(i)` | the check, then `pop(i)`, which moves the later elements down |
| `exchange(i, j)` | both checks, then `swap_elements` for a list. For an array and a slice `swap` of the two places if `i` and `j` differ: `swap` has two inputs for change, which must not be the same place. |
| `replace` of a place | `exchangeplace` of the runtime: takes the value and writes the new one. No loan is stored for it. |
| `clear`, smaller `resize` | elements without a planned release: `clear`, `shrink`. Else the runtime, from the last element to the first. If a release fails, the others still run. |
| larger `resize` | copies of the third input with the copy function of the type |
| `part`, `partToChange` | `part` of the runtime: the check of the two limits, then the `Span` with the access |
| `at[i]` | the check of the language, then access without a second check |

- The capacity of a list and the way in which it grows are those of Mojo.
- A `Slice` in a slot is the view itself, never the address of a variable with a view.
- The checks are ours and do not depend on Mojo, because the option `ASSERT=none` belongs to the user and removes those of Mojo (P20).

## 7. Text and positions

**Text** is `String` of Mojo. It is passed by reference, and the last use moves it. Copying a long text costs 3.2 ns for its count, a constant text nothing (P10). The unit is the byte of UTF-8. `Program` counts units only through the operations `units`, `codeAt` and `width`, which here are the number of bytes, the character at a byte, and the number of bytes that it has.

| Operation | Form |
| --- | --- |
| `===`, `compare`, `contains`, `startsWith`, `endsWith`, `find` | comparison of bytes. The order of UTF-8 bytes is that of the characters. |
| `join`, `+` and templates (`Join`) | `join` of the runtime: it measures all parts, takes one block and writes them. Numbers are written into the block without a text of their own. |
| `trim`, `upper`, `lower` | the runtime with the tables of `unicode`: the 25 characters of White_Space, which include U+0085 and not U+FEFF, and the full default case conversion of Unicode 17.0 with the final sigma |
| `split`, `replaceAll` with a text, `toBytes`, `fromBytes`, `fromCode`, `parse` | the runtime. `fromBytes` gives `null` for bytes that are no UTF-8. An empty text to look for fails in `split` and in `replaceAll` with the same fault. |
| `isEmpty`, `byteCount` | the count of bytes that `String` has |
| `characterCount` | one pass that counts the bytes that begin a character |
| `slice(p)`, `slice(p, q)` | the checks of the positions, then a new `String` of these bytes |

`lower` of Mojo makes `ασ` of `ΑΣ`, where Unicode has `ας`, and `strip` leaves white space outside ASCII (P4). So these three are functions of the runtime.

**`Position`** has the text and the offset in bytes. A position of an unequal text fails with the fault of the language. The comparison of the texts is first one of the pointer and the count, and only if they differ one of the bytes.

| Operation | Form, all in `runtime/position` |
| --- | --- |
| `start`, `end` | the text with the offset 0 or its count of bytes |
| `find`, `findLast` | the search in the bytes; the position or `None` |
| `after(b)` | comparison of the bytes at the offset; the position behind them or `None` |
| `next`, `previous` | the offset moves by the bytes of one character; `None` at the end or the start |
| `code` | the character at the offset, or `None` at the end |
| `offset16`, `at16` | a count from the beginning of the text |

The specification allows a backend to leave out the check, or to store the offset alone, where the compiler knows the text. `Program` gives no such answer (part 24, section 10), and the check always stands.

**Numbers as text.** Integers are those of Mojo. A float has the shortest digits that give the same number again, in the notation of [part 18 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/18-text-and-maps.md): `1e+21`, `100000000000000000000`, `1e-7`, `100`. Mojo finds the same digits and writes them as `1e+21`, `1e+20`, `1e-07`, `100.0` (P4). `number_text` takes the digits and writes the notation itself.

## 8. Maps and sets

`OrderedMap[K, V]` is a list of entries in the order of their keys and a table of positions, about 200 lines. A set has entries without a value.

- `Find` is one search and gives the position of the entry or none. The step to the value uses the position, so there is no second search.
- A key that is removed leaves a gap. The gaps are closed when more than half of the entries are gaps, at the next change and never in a loop.
- `replace`, and `remove` of a map, give the old value by a move, or `None`. `add` and `remove` of a set say whether the key is new or was there. `reserve` asks for room in the list and in the table.
- For `set` a replaced value is released first, and then the new one is stored. `clear` releases from the last to the first and keeps the memory.
- Keys are texts, whole numbers and truth values, as part 18 says.

`Dict` of Mojo keeps the order as well, also after removals (P9). It is not used because part 18 requires that gaps are closed, which `Dict` does not do.

| 100,000 texts as keys, ns for each entry (P9) | `Dict` | own |
| --- | ---: | ---: |
| add | 54 to 116 | 75 to 84 |
| find | 20 to 35 | 15 |
| remove 99 of 100 | 13 to 36 | 23 |
| loop over the 1,000 that are left | 59 to 62 | 0.7 to 1.1 |
| add one and remove the oldest, 10 in the map | 40 | 13 |

## 9. Shared, Weak, Atomic and Mutex

**`Shared` and `Weak`.** One block: strong count, weak count, value. The step to zero comes first and closes `upgrade`: it adds an owner only if the count is not zero, in one step with the test. Then the cleanup of the value begins, once. An `upgrade` from inside this cleanup gives `null`. All strong owners together hold one weak count, which is given up after the cleanup. So the block lives through it, also if the last explicit `Weak` is inside the value and goes away there. This ran with an upgrade on another thread (P23).

`ArcPointer` of Mojo is not used, for two reasons. `ArcPointer.deinit_with(f)` releases a value that Mojo does not release by itself, but `f` cannot raise, and a release of the language can fail. And its counts are always atomic, which costs 3.3 ns for each step up and down (P10). Our counts are atomic unless `Program` proves for the whole program that no owner of this block leaves its thread. That a type is not `Sendable` is no such proof.

**`Atomic`** is `Atomic[T]`. `load` and `store` are sequentially consistent, which is the default of Mojo. Only the counts of `Shared` use weaker orders. `Atomic` of Mojo asks for access for change in `store`, and in the language `a.store(v)` only reads `a`. The function `lendstate` of `runtime/place` gives this access, and it takes only an `Atomic` or a `Mutex` ([part 3](03-loans-and-releases.md#5-checks-of-loans), G2; P29).

**`Mutex`.** One word with the number of the thread that has the lock, beside the value. Taking and giving costs 3.6 ns, and a second attempt of the same thread is noticed at once and gives the failure of the language (P15). A thread that has to wait tries for a short time and then sleeps. A guard is a planned value with a pointer to the mutex.

## 10. Copies

`Program.copies(type)` says whether a value may be copied, and a `Copy` in core is the permission. This backend decides only how:

| Value | Copy |
| --- | --- |
| numbers, truth values, positions without a text, loans for reading | the bits |
| texts, `Shared`, `Weak`, `RegExp`, `Unknown` | the copy of Mojo or of the runtime, which counts |
| class, record, union | a function `copied` of the struct, field by field |

A struct for which `copies` says yes has the trait `Copyable`, and its constructor for a copy calls `copied`. In Mojo this trait allows only the written copy, `x.copy()`, and not a silent one (P30). So a function of a library with `T: Copyable` takes the types that the language lets it copy, and no others. `ImplicitlyCopyable` is given only to loans for reading and to unions of numbers. So Mojo never copies without an operation in core, and refuses an output that would (P30).

## 11. Constants

| Constant | Where it is | Loan of it |
| --- | --- | --- |
| number, truth value, `null` | written in place | the value |
| text | written in place, which makes no block (P10) | in a name before the call. If the loan can leave the function (`LoanFlow`), the text is a constant of the last row. |
| array, class, record, union that has only numbers inside | a `comptime` value of the module, in static memory through `global_constant` | a pointer to there (P28) |
| every other one: with a text or a list inside, or a list itself | in a block that the loop of the thread keeps | a pointer to there (P28) |

- `global_constant` takes only types whose copy is one of the bits, so no `String` and no `List` (P28).
- **The last row.** Mojo has no variables outside of functions. The [loop](05-tasks-and-threads.md#5-the-loop-of-a-thread) has a place for each of these constants. `loop.constant(k, make)` makes the value at the first use and gives a loan of it, and the end of the loop releases it. So a table of texts is made once, and a loan of a row can leave the function that found it. A function that reaches such a constant gets the loop as an input.
- If the constant is taken and not lent, a new value is made in place.
- A filled array whose elements are mostly equal is written as `fill` with the changes, computed by a function at compile time.
- A constant of the source has its written name.
- A function as a constant, also one made by `code`, is a function value with the empty environment ([part 4](04-functions.md#6-function-values)).
- A pattern is in [part 4](04-functions.md#13-regular-expressions).

## 12. Generic code

`Program` has closed instances only. What each part of the language for generic code is here:

| Part | In Mojo |
| --- | --- |
| instance of a function, a class, a record | a function or a struct of its own ([section 2](#2-the-form-of-each-type)), named with a number ([part 1](01-output.md#6-names)) |
| input that is copied before the call (`T` with `ImplicitlyCopyable`) | a `Copy` of core. For numbers it is nothing. If `Verified.spare` names it, the call gets the place itself. |
| default of a type parameter, types that follow from a claim | nothing. The instance has the types that were found. |
| `...xs` as a list of types | nothing. The instance has one input for each. |
| union as a bound, `typefn` with an entry for each arm or each type of numbers | nothing. The instance has the arm or the type that was chosen, and the operation of this type. |
| higher kinds, `F<_>` | nothing. `F<int32>` is closed in each instance, and is the struct of that type. |
| several constructors, methods or static functions with one name | [section 3](#3-classes-and-records) |
| `ast`, `code` | functions like others ([part 4](04-functions.md#3-instances)) |

## 13. Sizes

- `Int` of Mojo has the width of the platform. Counts of the language are `uint32`. The specification names no error for a list or a text with more elements, and no check is made for it.
- `layout/union` computes the number of words with `size_of` of Mojo as a `comptime` value, so no size is computed twice.
- A value has no limit in Mojo that we know of. If `mojo build` has one, the target refuses the type with MOJO_LIMIT at its first use. None is known today.

## 14. Tests

| Proof | Group |
| --- | --- |
| each file of the runtime at its limits, with and without the address checker | runtime |
| the form of each row of section 2, and which field gets the pointer in classes that contain each other | layout |
| Copy a union after a class with a list was excluded, then after a class with a loan for change and a counter. There is no path for the excluded arm. Copy a class with a loan of a list and a counter at 0, and raise the counter of the copy: both see the list, and `100 * original.count + copied.count` is 1. Then through a wider union, and with a `Shared` whose owners are counted. | programs |
| each row of section 11 lent, returned from a function and used after it; two uses of a table are one value | programs |
| `exchange` with equal and different positions for an array, a list and a slice | runtime |
| texts, positions and maps against the tables of part 18 | cases |
| two instances of one class and of one function that differ only in a type; two constructors and two methods whose inputs are equal in Mojo; a `typefn` over the types of numbers; `F<_>` with a class and with a list; an input that is copied beside one that is spared | programs |
| access to lists, maps, `Shared` against programs by hand | cost |
