# Output: from Program to files

Covers `src/tree`, `src/printer`, `src/runtime`, `src/selection`, `src/project`, the command and the tests. The representation of values is in [values.md](values.md), the translation of bodies in [bodies.md](bodies.md) and [suspension.md](suspension.md).

## 1. Directory structure

This is the complete list. `test/structure.test.mjs` compares it with the disk in both directions. `(not written yet)` stands behind a file that is planned; the mark goes away in the commit that adds the file. A folder without files in this list can contain any.

    src/
      index.ts                what a caller of the backend can use
      tree/                   Mojo as data
        binding.ts            bindings: a wanted name, or none
        block.ts              the statements of a block
        expression.ts         expressions
        intrinsic.ts          names of Mojo and its library that generated code uses
        item.ts               items of a module: import, struct, function, constant
        literal.ts            numbers, texts, truth values
        operator.ts           operators
        precedence.ts         binding strength
        routine.ts            inputs with their conventions, result, error, body
        rows.ts               rows of one type with lists of them
        run.ts                a list in the pool of one row type
        statement.ts          statements
        tree.ts               one output module
        type.ts               types of Mojo with their arguments and origins
      printer/                the only place that produces text
        code.ts               expressions, statements and functions
        module.ts             imports and items
        names.ts              the final name of each binding
        numbers.ts            numeric literals
        strength.ts           where parentheses are needed
        types.ts              types (not written yet)
        words.ts              reserved words, identifiers in backticks, quoting
        writer.ts             the growing text with its indentation
      runtime/                modules that a program gets if it uses them
        atomic.mojo           (not written yet)
        block.mojo            (not written yet)
        catalog.ts            the list of all functions and types of the runtime
        failure.mojo
        files.ts              the runtime files that the output uses
        function.mojo         (not written yet)
        list.mojo             (not written yet)
        loop.mojo             (not written yet)
        map.mojo              (not written yet)
        mutex.mojo            (not written yet)
        number.mojo
        numbertext.mojo       (not written yet)
        place.mojo            (not written yet)
        position.mojo         (not written yet)
        shared.mojo           (not written yet)
        slice.mojo            (not written yet)
        slot.mojo             (not written yet)
        task.mojo             (not written yet)
        text.mojo
        unknown.mojo          (not written yet)
      layout/                 how values and loans are represented
        automatic.ts          which types Mojo releases by itself (not written yet)
        box.ts                classes that contain themselves, and where the pointer is (not written yet)
        class.ts              the struct of a class: fields, traits (not written yet)
        counts.ts             whether the owners of a `Shared` are counted atomically (not written yet)
        environment.ts        the environment of each closure: in the frame or on the heap (not written yet)
        layout.ts             the answers of all files
        loan.ts               which types contain a loan for reading or for change (not written yet)
        suspended.ts          whether the frame of a task or sequence lies in place or in a block (not written yet)
        table.ts              the tables of interface values (not written yet)
        type.ts               the type of Mojo for a closed type
        union.ts              tag, size and arms of a union (not written yet)
      selection/              what is emitted, into which file, under which name
        diagnostic.ts         why a program cannot be emitted
        exports.ts            the functions that a caller of the output can use
        links.ts              external operations and what implements them
        modules.ts            which module becomes which file
        names.ts              the name of each function and constant in its module
        native.ts             native files and how the output names them (not written yet)
        options.ts            what the caller selects
        taken.ts              the names that are taken in several places
      emit/                   from operations to the tree
        array.ts              fixed arrays and lists from their elements (not written yet)
        body.ts               one body, operation by operation
        build.ts              classes, unions, absence (not written yet)
        call.ts               calls: inputs, conventions, results
        closure.ts            environments and function values (not written yet)
        compute.ts            arithmetic, comparisons and tests as an operation
        constant.ts           constants in place and of a module
        control.ts            branches and loops
        expression.ts         short names for making rows of the tree
        failure.ts            the `try` around operations that can fail
        frame.ts              the state of one body: names, open expressions, statements
        grant.ts              checks the rules for loans in a finished body (not written yet)
        iterate.ts            the step of a loop over a value (not written yet)
        level.ts              the blocks of the output, and the innermost one around two operations
        library.ts            calls of a Mojo library with their conversions (not written yet)
        link.ts               names from other modules, and the imports they need
        module.ts             one output module
        number.ts             arithmetic, comparison, conversion and their checks
        operand.ts            an operand at its use, or a name before
        place.ts              a place as an expression of Mojo
        protect.ts            written `try`, `catch`, `finally` (not written yet)
        release.ts            lists of releases, the release function of a type (not written yet)
        resume.ts             the way back to a point of suspension (not written yet)
        shared.ts             `Shared`, `Weak`, `Atomic`, `Mutex` (not written yet)
        source.ts             the body that is translated, with the answers about its slots
        struct.ts             the struct of a class or a union with its functions (not written yet)
        suspend.ts            the frame of a task or a sequence (not written yet)
        text.ts               texts from parts, operations on texts
        transfer.ts           moves, copies, loans, stores
        union.ts              tests of an arm, a value in a wider union (not written yet)
        variable.ts           where the variable of each slot is declared
        view.ts               interface values (not written yet)
      project/                from modules to files
        emission.ts           the order of the steps, and the result
        files.ts              a generated file, a link to a folder
        manifest.ts           `manifest.json` (not written yet)
        options.ts            the options that `mojo build` has to get
        start.ts              `start.mojo`
    libraries/                reading Mojo packages, beside src
      describe.ts             the answer to the shared compiler (not written yet)
      document.ts             the JSON of `mojo doc` as rows (not written yet)
      find.ts                 from a name to a package on the disk (not written yet)
      forms.ts                the form of a type of Mojo in Tsonic (not written yet)
      links.ts                the exact function behind each description (not written yet)
      signature.ts            the text of a type, an origin and a condition as a tree (not written yet)
      standard.json           functions of Mojo's own library that need nothing, each with its source (not written yet)
      tool.ts                 what the reader needs from the computer: run `mojo doc`, its version, read a file, the cache (not written yet)
      tool.mjs                the same functions on Node, only for building (not written yet)
      tool.mojo               the same functions in the finished command (not written yet)
      tool.rules.json         the statements about them (not written yet)
    compiler/
      target.d.ts             the declarations of what `src/index.ts` exports, for a caller in JavaScript
    scripts/                  building with the released compiler
      build.mjs               builds `dist`
      target-sources.mjs      the modules of `src`, and the four functions on text that have no body
      target.mjs              what the build of the shared compiler has to know about this package
    command/
      main.ts                 `tsonic-mojo`: gives the shared command line this target (not written yet)
    test/
      architecture/
        rules.ts              the rules of sections 1 and 2 for the shared architecture test
      structure.test.mjs
      cases.test.mjs          the shared cases with calls
      pending.txt             sorted names of shared programs that require a later slice
      programs.test.mjs       whole programs
      programs/               one folder for each program: sources, expected output, order of releases
      output.test.mjs         the text of small bodies
      output/
      runtime.test.mjs        builds and runs the tests of the runtime
      runtime/                tests in Mojo, one for each file of the runtime
      libraries.test.mjs      (not written yet)
      libraries/              small Mojo packages, their descriptions; calls at the limits for `standard.json`
      cost.test.mjs           ours against Mojo written by hand
      cost/
      support/
        blocks.c              counts blocks of the heap
        build.mjs             `mojo build` with limits for memory, time and processes
        join.mjs              many cases as one program
        program.mjs           compiles the sources of a folder and writes the output

**Answers of the shared compiler.** What every backend asks of a program is in its folder `program`: `body-list`, `outline`, `order`, `operands`, `reach`, `nesting`. No file here repeats one of them.

## 2. Imports

The folders have one order: tree, runtime, printer, layout, selection, emit, project. A folder imports only from earlier ones, and no file imports in a circle.

| Folder | Reads of the shared compiler |
| --- | --- |
| tree, printer | `base`, `platform` |
| runtime | `base` |
| layout, selection, emit, project | `Program` and what its rows refer to |

`tree` and `printer` do not know Tsonic. `libraries` is written in Tsonic too and imports nothing from `src`, and `src` nothing from it. No file of `src` contains the name of a library or compares a name of the program with a text.

### File length

The structure test checks authored files in `src`, `libraries`, `compiler`,
`scripts`, `command` and `test`. Use the same paths as the inventory,
including open test subdirectories. Count the lines of TypeScript,
JavaScript, Mojo and C source files, including declarations. Count a last
line without a newline once. A final newline after line 600 adds no extra
line. Report all paths over 600 with their counts. Review files over 500
for natural splits. No count replaces the review of responsibilities.
Use the shared length check when the pinned compiler provides it.

## 3. What is read from Program

| Question | Answer in Program | Read by |
| --- | --- | --- |
| functions, closures, their inputs, results, slots | instances and signatures | emit/body |
| operations and blocks | core | emit |
| fields of a class, arms of a union, elements | `classLayout`, types | layout |
| what a release does | `Cleanup { hook, parts }` | layout/automatic, emit/release |
| when what is released | `exits`, `replaced`, `continuations`, `flags` | emit/failure, emit/release |
| what can fail, and what ends | `fails`, `completes` | emit/failure, emit/control |
| which temporaries can be written at their use | `lateNesting` of `program/nesting` | emit/source |
| what lives across a suspension, what is filled at each way out | `live`, S2 | emit/suspend |
| who made a task, who can start one | S3 | layout/suspended, emit/call |
| access, sources and last use of each loan, proofs of no overlap | S3 | emit/grant |
| functions behind an interface | deliveries | layout/table |
| external operations | `externals` with ids | selection/links |
| places in the source | origins, sites | emit/failure |

## 4. Tree and printer

One `Tree` for each output module, made as in the backend for JavaScript: rows that refer to each other by position, lists in a pool. `emit` creates bindings with the name that the program has, or none. It never makes a name.

| Kind | Rows |
| --- | --- |
| expression | reference, intrinsic, literal, member, element, call with type arguments, unary, binary, choice (`a if c else b`), move (`x^`), list |
| statement | evaluate, discard (`_ =`), declare (`var x: T`, `var x: T = …`), assign, return, raise, if, while, break, continue, try with one `except`, the check of a name given with `-D` |
| type | name with arguments, function type, origin parameter, wildcard |
| item | import, struct with parameters, traits, fields and functions, function, `comptime` constant |

**Names.** The spelling of the program stays. A reserved word is written in backticks. A name that is taken gets a number: `value_1`. `main` is taken in every module except the start file, because Mojo sees the start of a program in it wherever it stands, and does not let it raise a `Failure`. An overloaded function gets a number after the first one, because Mojo would otherwise choose again between them. A closed instance of a generic function is a function of its own, `first`, `first_1`. A name of the program can hide a name of Mojo's prelude, such as `List`. So the printer writes names of the library through an import with a name that is free, only in modules where this happens.

Mojo has no names for an export that differ from the name of the function. So `selection/names` gives every function and constant of a module its name before any module is written, and the others import it by that. The printer gives a definition exactly this name, and moves everything else out of its way.

**Text.** Indentation of four spaces, one statement on a line, parentheses only where they are needed. `mojo format` is not run: it would add a tool to step 1 and changes nothing in the meaning.

### Field declarations for ordinary classes

A closed class with automatic fields first needs an ordinary declaration.
For example, a value with two integer fields has this output.

    @fieldwise_init
    struct Point(Movable):
        var x: Int32
        var y: Int32

Use the following boundary for this part of slice 2.

* `tree/item.ts` defines `StructField(name: string, type: Id<Type>)`
  and `StructItem(binding: Id<Binding>, fields: Run<StructField>)` as
  implicitly copyable rows. Add the latter to `Item`. The field name is
  the member spelling chosen for that type. It occupies no module binding.
  `tree/tree.ts` stores the fields in `fields: Rows<StructField>`.
  The run follows field order even when other rows intervene in the pool.
* `printer/module.ts` declares the binding in the module pass before any
  imports. `printer/code.ts` owns `structure(item: StructItem): void`
  on mutable `Code`. Print the decorator, name, trait and fields using the
  normal writer, module binding, identifier escaping and type printer.
  Restore indentation after the final field. Use the same line breaks as
  for functions. Reserve `Movable` as a prelude name in
  `tree/intrinsic.ts` and use `Names.intrinsic` to print it. Import an
  alias only for a hidden trait that the declaration uses. The decorator
  `@fieldwise_init` is fixed syntax in Mojo 1.3.0. Always print it
  literally. A function of that name can coexist with the decorator.
  Importing `fieldwise_init` from `std.prelude` fails even with an alias.
* The emitter supplies a byte for a class with no fields, as specified in
  [values](values.md). A zero-length run at this boundary is an internal
  error. This declaration form never adds a `Copyable` trait. It is for
  complete ordinary values only. Construction in source order, partial
  initialization, storage of loans and planned release belong to later
  emitter work. Never route a class needing those features to this form.

Check the printer independently through `test/output/client.ts` and
`test/output.test.mjs`. Compile and run the printed Point in Mojo, read
fields by name, check the numeric result, repeat with a keyword as a
field and functions called `Movable` and `fieldwise_init`. Compile the
combined case and call both functions. Require an alias only for the
trait. Check two field runs in one module and a type referenced before
its definition. Reject a run
without any fields. The source-to-class tests come with the emitter.

**Warnings.** The output adds none of its own: a result that is not used is written `_ = …`. Mojo also warns about three things that the source itself says: a value that is stored and never read, a constant condition, and an operand behind one. The output keeps them, because it is a translation and not an optimizer. The tests refuse every other warning.

**Two properties of the grammar.** `a < b < c` compares twice, so a comparison inside another one always has parentheses. A literal has no type of its own and is exact without a limit, so `emit` gives one of two literals a type: `Int32(1) + 2`.

## 5. Files

    out/mojo/
      start.mojo                      the loop, main, the text of an error that nobody caught, exit code
      manifest.json                   version of Mojo, options, files, exports, links
      tsonic_program/<package>/<path>.mojo     one file for each module of the program
      tsonic_runtime/<file>.mojo      only the files that are used
      tsonic_native/<package>         a link to the folder with the sources of that package

- `start.mojo` is not part of a package. If it were, Mojo would have the module twice (P7).
- Modules of a program can import each other in a circle. Mojo allows it, also for classes that refer to each other through a list (P7).
- **Runtime as source.** It is copied, not compiled in advance. A compiled package works only with the exact version of the compiler that made it, and the source of the files that are used adds little to the compile time.
- **Native files** are compiled in place and not copied (rule B2 of part 13). The import is `from tsonic_native.app.views.render import paint`. The link to the folder gives every package a name of its own. With `-I src` alone, the folders `views` of two packages would be the same module. A folder that is no identifier, such as `my-views`, is written in backticks (P7).
- The three folders begin with `tsonic_` so that they cannot hide a library.

## 6. Options

`mojo build` needs options from us, and one of them decides about correct results (section 3 of the HLD). They are in `manifest.json`, and `tsonic-mojo options` prints them:

    tsonic-mojo build
    mojo build $(tsonic-mojo options) out/mojo/start.mojo -o app

    -I out/mojo --fp-mode contract=off -D TSONIC_BUILD

`main` of `start.mojo` begins with `comptime assert is_defined["TSONIC_BUILD"](), "…"`. Mojo allows this only inside a function. Without our options the build ends with this message (P5). Everything else, such as the level of optimization, belongs to the user. A library of the program is found by Mojo as in every other project, through pixi.

## 7. The command `tsonic-mojo`

`command/main.ts` gives the command line of the shared compiler this target: its name, its backend, its reader of libraries. `build`, `check` and the messages come from `tsonic/command`. The only addition is `options`.

**The finished command is a native program.** `src`, `libraries` and `command` are written in Tsonic. The only code outside of the language is `libraries/tool`, with one file for each platform, and the platform files of the shared compiler. Node is used to build and to run the command until this backend can compile the compiler (slice 8). Then the same sources are compiled with it: `tsonic-mojo build` in this repository, `mojo build`, and the result is `bin/tsonic-mojo` in the package for pixi. No file is written a second time for this.

**Check without Node.** The last test of slice 8 installs the package into a new folder in which `node` and `npm` cannot be found. The installed command then builds a program that uses `std` and a small package from pixi. So it starts `mojo doc` itself, reads a real package and writes modules, and `mojo build` makes a program that gives the expected output. That the compiler can compile itself does not show this.

`tsonic-mojo build` never starts `mojo build` (rule B1). It starts `mojo doc` for libraries, and `mojo --version` once.

## 8. Selection

| File | Owns | Excludes |
| --- | --- | --- |
| options | what the caller selects: exports, an application or a library | |
| diagnostic | the codes and texts of what this target refuses | |
| links | compares the ids of `Program` with the table of the reader: exactly one link for each, with the same package and content | calling it |
| native | the folder and module of each native file | its contents |
| modules | the path of each output module | names inside |
| names | the name of each function and constant in its module | names inside a function |

| Code | Case |
| --- | --- |
| MOJO_VERSION | the installed Mojo is older than the pinned one, or there is none |
| MOJO_EXPORT | the selected functions are none, or two have one name in one module |
| MOJO_LINK | a link is missing, double, old, or cannot be called so that only this overload fits |
| MOJO_LIMIT | a type is larger than Mojo allows or an application has more than one start |

A library as output is a package of Mojo: the exported functions are in `tsonic_program/<package>/__init__.mojo` under their names. The inputs have the types of [values.md](values.md).

## 9. Tests

| Test | Shows |
| --- | --- |
| structure | the list of section 1, imports, circles, length and inputs of functions |
| output | the text of small bodies, one for each row of the tables in the design |
| cases | the shared cases that have calls give the expected result. Many cases are joined into one program, because each build takes 3 s before it compiles anything (P13). |
| programs | whole programs: output, order of releases, and no block left on the heap. Four of them fail with E in the body and with A and B in two releases: in a function, in a tree that is released with the list of pending work, in a frame that is closed, and in a replacement, where the new value has to be in its place. The trace and the final error are compared. |
| runtime | each file of the runtime, in Mojo |
| libraries | the description of small packages, and calls with every form of [libraries.md](libraries.md) |
| cost | time and number of blocks against Mojo written by hand. The limit is 1.1 times for numbers, loops, calls and lists, and 1.5 times for the items of a sequence. |

- **Blocks.** `test/support/blocks.c` replaces the two functions of Mojo's own runtime that allocate and free, and counts. `malloc` would show nothing, because Mojo does not use it (P6).
- **Checkers.** `programs` and `runtime` are also run with `--sanitize address`, and those with threads with `--sanitize thread`. Programs with loans run with `-O0` and `-O3` as well, and the results must be equal.
- **Nesting.** Each shared program also runs with every operand in a name. The trace must be the same.
- Every build runs with 8 GB, 8 cores, a limit of processes and a time limit.
- The tests run after a slice of [work.md](work.md) is written, not after each change.
