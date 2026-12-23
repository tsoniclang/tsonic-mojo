# High-level design of the target Mojo

## 1. What it does

Input: a checked `Program` of the shared compiler. Output: a folder of Mojo modules that `mojo build` turns into a native program. The backend takes no decision about types, ownership, order or errors. It decides how values are represented in Mojo and how each operation is written.

    Program -> selection -> layout -> emit -> tree -> printer -> text
    project runs these steps and gives the files

This is the execution order in `project/emission.ts`. The dependency order in
[output §2](output.md#2-imports) is different. For example, selection runs
before emission, and the emitter imports the tree it creates. The project
selects entries and checks links before it constructs the layout.

At the end of a slice and whenever a file changes owner, compare the
boundaries with the JavaScript and .NET backends under section 9 of the
shared compiler HLD. Follow one representative operation through all three.
For example, a write that replaces a resource gets its release list from
the checked operation. Layout chooses how to store the resource. Emission
orders the release and store. The printer only renders that tree. The runtime
and the library reader must stay independent of this ownership decision.

Run the shared architecture rules through `test/structure.test.mjs`. Review
the largest source, runtime, harness and test files for unrelated subjects.
Prefer files of at most 500 lines. The maximum is 600. Split by
responsibility and aim for functions shorter than 40 lines. The shared checks enforce
60 lines and five inputs per function, with eight inputs allowed at the
public index. Check the inventory in [output §1](output.md) before adding
or moving a file.

**Version.** Mojo 1.3.0 of 2026-12-17, the current stable version. The output names it, and `tsonic-mojo` refuses an older one. A newer version is taken over by changing the pin after all tests have passed with it. There is one version at a time and no code for older ones.

**What we rely on.** Only names that the manual or the documentation of the library describes. Names that begin with `__`, such as `__mlir_op`, are not used, because Mojo states that they can change. Coroutines of Mojo are not used, because their types are private.

## 2. Choices that everything follows from

| | Choice | Handwritten Mojo | Why ours costs no more |
| --- | --- | --- | --- |
| D1 | The plan of releases in `Program` is printed. A type whose release can be observed is a struct with `not Deinitable`, so Mojo never releases it by itself and refuses a program that forgets one. | a destructor `__deinit__` | the same calls. Mojo releases after the last use and not at the end of the scope, so a destructor would run too early for Tsonic (P1). |
| D2 | All other values are left to Mojo. | the same | the same |
| D3 | A loan as an input is a reference of Mojo (`x: T`, `mut x: T`). A loan that is stored or returned is a `Pointer` with a wildcard origin: `ImmUnsafeAnyOrigin` for reading, `MutUnsafeAnyOrigin` for change. The backend checks its own rules for them. | references and pointers with exact origins | the same machine code: equal times for summing and adding lists (P8) |
| D4 | Every class, union, function and interface value lies in place. The heap is used only for lists, texts, maps, `Shared`, classes that contain themselves, tasks that can go on while their caller does something else, and environments that outlive their function. | the same | the same number of blocks |
| D5 | One Mojo struct or function for each closed instance. | a generic function with parameters | the same speed, because Mojo makes one copy for each instance as well. Size and compile time in P12. |
| D6 | An error is a typed error of Mojo, `raises Failure`. | `raises` with `Error` | faster: 1.6 ns against 4.4 ns for a call that fails every second time (P10) |
| D7 | Tasks and sequences are state machines of our own. The written loops stay, and a step goes back to its place by skipping. A task belongs to the loop of its thread and goes on without being awaited. Its frame lies in the frame of its caller if nobody can tell the difference. | an iterator struct, nested structs | 0.74 to 0.92 ns against 0.66 to 0.71 ns for an item (P11). Five nested waits cost 50 ns through the queue and need no block; five blocks cost 176 to 194 ns (P17). |
| D8 | The output contains no name of a library except those that the program links to. | | |

## 3. Correctness that Mojo does not give by itself

Six things in Mojo differ from Tsonic without a message from the compiler. Each has one owner in the backend and tests of its own.

| Difference | Seen | What we do | Owner |
| --- | --- | --- | --- |
| **Operands are read late.** In `a + bump(a)` the variable `a` is read after the call. | P3 | An operand is written at its use only if nothing after it can change any part of the calculation of its place. Otherwise it gets a name first. The shared compiler should answer this (S1). | emit/operand |
| **`a * b + c` is rounded once** by default, not twice. | P5 | `--fp-mode contract=off`. The output does not compile without our options, see [output.md](output.md), section 6. | project/options |
| **Memory can be freed while a loan is alive**, if its origin is "untracked". | P2 | Loans have the wildcard origin, which keeps every value alive while the loan is used. "Untracked" is allowed only inside the runtime, for blocks that the runtime owns. | layout/loan |
| **Mojo does not check loans with a wildcard**: neither overlap nor a move of the owner. | P18 | rules G1 to G7 ([values.md](values.md), section 3), checked before printing | emit/grant |
| **Numbers are passed by value** also where a loan of them is returned. | P18 | such an input is declared with `ref` | emit/transfer |
| **Division rounds down**, `%` follows it, and a float that does not fit gives an arbitrary integer. | P4 | functions in the runtime, checks in place | emit/number |

## 4. Two compilers check the ownership

The shared compiler proves the plan. Mojo checks the printed plan again: a forgotten release, a double release and a use after a move are errors in Mojo for every type of D1 (P1). So a mistake in the plan or in this backend is usually found by `mojo build`, and not at run time. This does not cover loans: with the wildcard origin Mojo does not check whether a loan outlives its source. Our checker has proved it for the program, and `emit/grant` checks that the output still keeps to that proof. The tests run with the address checker of Mojo in addition.

## 5. Limits

| Limit | Behaviour |
| --- | --- |
| Mojo has no `goto` and no labels. | Leaving several loops sets a flag (section 6 of [bodies.md](bodies.md)). |
| A struct cannot have a field with the wildcard origin. | Each struct that contains loans gets an origin parameter for reading, for change or for both, and every use of it names the wildcards (section 3 of [values.md](values.md)). |
| Expressions can be nested 1000 deep. | `emit` gives a name to a part of an expression at depth 100, as the backend for JavaScript does. |
| A program needs four shared libraries of Mojo, together 6.2 MB. | They come with the package `mojo` and are not ours to change. How a finished program is passed on is an open question ([work.md](work.md)). |
| The stack ends at some depth of recursion. | The program ends. Recursion 100,000 deep ran (P14). Releases do not depend on the stack (S9). |
