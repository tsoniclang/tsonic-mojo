# 7. Command

What `tsonic-mojo` adds to the command line of the shared compiler. [Part 21](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/21-command.md) of the specification has the commands, the messages, the rounds in which sources are found, the rules for the output folder and the interface `Target`. The rules for packages are in [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md).

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `main` | the start: makes the target, runs the shared command, ends with its code | everything else |
| `target` | the class that implements `Target`: which file answers which question | the answers |
| `settings` | the fields of `mojo` in `tsonic.json` | `output`, which every target has |
| `describe` | the rows of the reader as calls of `Answer` | reading a package |
| `links` | the rows of the reader and the functions of native files as links of the backend | which functions are reached |
| `manifest` | the text of `manifest.json` | its data, which `project/manifest` has |
| `create` | the files of `new` and the build line used in the task and by `build` | the options of the backend |

`command` is the only folder that knows both `src` and `libraries`.

## 2. Settings

| Field | Default | Meaning |
| --- | --- | --- |
| `exports` | none | functions that code of Mojo calls: for each file a list of names. Only a package without `main` can have it. |
| `output` | `out/mojo` | [part 13](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md#3-form-of-a-package) of the specification |

    { "targets": { "mojo": { "exports": { "src/greet.ts": ["greet", "leave"] } } } }

The version of Mojo, its options and the packages are in `pixi.toml` (rule B3). There is no field here that says whether a package can be trusted.

## 3. New packages

`tsonic-mojo new` writes `tsonic.json`, `src/main.ts` or `src/index.ts`, `pixi.toml` with the channels of Mojo, the pinned version and the platform requirements, and the settings for an editor: a `tsconfig.json` with `"moduleSuffixes": [".mojo", ""]`, so that the editor opens the files of this target ([part 13, section 4](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/13-modules.md)). The shared command decides which of them are written and leaves files alone that exist.

For a new application, `pixi.toml` has a `build` task. It runs `tsonic-mojo build` and only on success the line for `mojo build` of section 4. Use the same options and formatter as the printed line. The shared command supplies the output folder from the settings or the shared default. Quote a folder with spaces or punctuation for the shell, then quote the task text for TOML. A library has no launcher and gets no such task. Keep an existing `pixi.toml` unchanged.

Use `platforms = [{ subdir = "linux-64", glibc = "2.38" }]`. The solver
targets these platform requirements even on a newer host. A bare
`linux-64` selects a baseline below the one needed for the native
command. Check the version against the command recipe's virtual
`__glibc` dependency and the Mojo pin against `mojo-compiler`. The
release check makes the same comparison with the installed library
records. Every existing workspace keeps the platform it selected.

## 4. Check and build

| Function of `Target` | Here |
| --- | --- |
| `name`, `program`, `ending` | `mojo`, `tsonic-mojo` with its version, `.mojo` |
| `configure` | the fields of section 2 |
| `installed` | the direct dependencies of the package that asks, with their versions and folders. For the package of the command these are the names below `[dependencies]` in `pixi.toml`, for an installed one those in its record in `conda-meta`. A package has its sources in Tsonic in `share/tsonic/<name>` of the environment, and one without this folder is no library of Tsonic. |
| `describe` | runs `mojo --version` once even with no imports, then `mojo doc` once per imported Mojo package |
| `emit` | runs `mojo doc` once for the native files of each package, compares them with their declarations, and gives the links, the backend, the files of the output |
| `created` | the files of section 3 |

- **`check`** does the same as `build`, also `emit`, and looks at the place of the output. It writes nothing. So both find the same.
- **`build`** writes the folder of [part 1](01-output.md#9-files-of-a-build), with a link to the native files of each package (`output.link`), and never starts `mojo build` (rule B1).
- **The next step.** The target gives the whole line for `mojo build` with `output.next`, and the command prints it. There is no command that prints only the options.

      tsonic-mojo build
      mojo build -I out/mojo --fp-mode contract=off -D TSONIC_BUILD out/mojo/start.mojo -o app

- **Version.** A missing tool, a failed version query or a different version ends the question with `Answer.refuse` and MOJO_VERSION at `tsonic.json`. The finding names the required version and the installed one if known. On success the reader uses the checked version for `std`. The command’s own `--version` needs no Mojo.
- Look up a native module once per declaration in the documentation of its package. Distinguish a missing file from a file outside a Mojo package. A failure to read the package is reported once, as in [part 6](06-libraries.md#3-reading).
- A finding has a place in the source. For a file of a target it is the file `name.mojo.ts`.

## 5. Manifest

| Field | Contents |
| --- | --- |
| `target`, `program` | `mojo`, the name and version of `tsonic-mojo` |
| `mojo` | the pinned version |
| `options` | the options of `mojo build` |
| `start` | `start.mojo`, or nothing for a library |
| `files` | the files of the output |
| `exports` | one or more selected functions, each with its module, name in Tsonic, name in Mojo and two flags. `fails` says the call can fail and `waits` says it returns a task. The task keeps its own error. |
| `packages` | name, version and content of each Mojo package that was described, once in the order the reader first read the packages |

`command/manifest` writes the text itself, field by field. Use the package identities the reader already holds. Quote each text, escaping a quote and a backslash. Use two hexadecimal digits after `\u00` for a control code below 32. Preserve all other characters. There is no general writer for JSON.

## 6. How the command is built

- `src`, `libraries` and `command` are written in Tsonic. Code outside of the language is only in `libraries/tool`, with one file for each platform, and in `platform`.
- The [build inputs](../../../README.md#requirements) are siblings. The released compiler uses the platform declarations from `src/platform/catalog.ts` of the shared compiler. Its `core` module supplies the names the released compiler needs, and `list`, `strings` and `unicode` have the same declarations as in the JavaScript build. The command package uses `portable()` to obtain those modules for a compiler that knows the names of the language. The package resolves imports directly against the current file names.
- Node builds and runs the command for the tests.
- For the native command, compile the same sources with `tsonic-mojo build` in the package that `scripts/command-package.mjs` writes, then `mojo build -O3`. `scripts/native-command.mjs` does both and puts the program and its files into a new folder, as the package for pixi has them: `bin/tsonic-mojo`, and `share/tsonic-mojo` with `version` and `mojo/tsonic_runtime`. The program finds them through its own path.
- The same builder can take the sources of the JavaScript target. Both commands use `libraries/installation.mojo` for their directory and version, `libraries/json.ts` for metadata and `platform/backend/bytes.ts` for input. The builder resolves `@mojo/json` and `@mojo/bytes` to those two sources. The JavaScript command owns its reader and its files in `share/tsonic-js`, specified in part 7 of that target. Only a request that needs JavaScript analysis or Node resolution starts the reader process.
- **`platform`** keeps the replacements for the shared compiler at the top level and those for the Mojo backend in `backend/`. It has for Mojo what the shared compiler and `src` declare and leave to the platform. The package has these files in the place of the declarations, with the same names. What the language can say is written in Tsonic, and only the rest has a native file.

| File of `platform` | In Tsonic | Native |
| --- | --- | --- |
| `core`, `words`, `choice` | everything | |
| `list` | a class around `T[]`. Check the index against the original count. Exchange appends the incoming owner, swaps it with the chosen row and returns the last row. A list owns the incoming value on failure and the old value on replacement. An unconstrained element on its own or in a fixed array could require finishing. | |
| `names` | a `Map<string, uint32>` and the texts in their order | |
| `unicode` | a text is built as a list of parts, because the last part can be taken away again | |
| `input`, `backend/bytes` | the bytes of a file, `uint8[]`. `bytes` makes an input from them (`@libraries/bytes`). | |
| `utf8` | the limits, and the answer | whether bytes are UTF-8 |
| `strings` | | a unit is a byte. A position inside of a character is none. |
| `ieee` | the pair of words | the bits of a float |
| `wide` | the pair of words | whole numbers of any size: a sign and a `List[UInt32]`, the lowest word first. A conversion or a shift that computes the length in words allocates the result once. Division is the one of Knuth (volume 2, 4.3.1, algorithm D). |
| `backend/format` | | numbers for source literals. Both targets use the exact value widened to `float64` before formatting. On the JavaScript target the literal itself must give the rounded `float32` value. The language conversion to text keeps the original width. |

- **Offsets.** Inside of the finished command an offset counts bytes, and on Node units of UTF-16. The shared compiler converts what it gives to a caller ([part 1 of the specification](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/01-source-to-signatures.md#2-base-and-source)), so both write the same lines and columns.
- The finished command needs neither Node nor npm (principle 6 in part 13).
- **What a program needs to run.** A finished program needs four shared libraries of Mojo, together 6.2 MB, which the package `mojo` installs. They are not ours to change or to deliver.

### Packages for pixi

Each repository supplies a `recipe.yaml` for `rattler-build`. The command
recipe takes the installation from `scripts/native-command.mjs`. It includes
the program, its version, the runtime and the license. The program loads
the Mojo runtime from the installed environment. An absolute search path
into the machine that built the package is an error. Require the pinned
Mojo version and the virtual package `__glibc` at least 2.38 on Linux x64.

A library recipe takes the unscoped name, version, files and license from
the repository's package metadata. It installs the files under
`share/tsonic/<package>`. The import name stays in `tsonic.json`.
Each recipe declares the exact Mojo version and the native libraries the
package needs. The application needs only the installed package.

Before release, `scripts/pixi.mjs` uses a separate pixi environment to run
`rattler-build` with the four recipes. The output is one local channel.
Install the command into a fresh environment. Check the executable's
library search path and verify that the dynamic loader resolves
`libKGENCompilerRTShared.so` inside that environment. Run `tsonic-mojo new`
in two empty folders. For each one add the local channel and direct
dependencies, run `pixi install`, run the generated task with
`pixi run build` and run the result. One program uses only the JSON
library. The other uses `js:` and `node:` together. Check the versions,
installed files and results. This trial uses the real package channels
and runs separately from `npm test`. It publishes nothing.

## 7. Tests

| Proof | Group |
| --- | --- |
| At the count and one above it, exchange and replacement fail without changing any row. Check texts and the release of each owner exactly once. | command |
| packages that `check` and `build` accept and refuse; the files, the messages, the exit code; the printed line builds the program | command |
| `new` in an empty folder, and in one with a `pixi.toml` or a `tsconfig.json` | command |
| an installed package imports a package that only the application depends on: refused | command |
| every finding of `build` comes from `check` too, such as a function that is missing in a native file | command |
| one version query with and without imports, refusal for missing or wrong Mojo, none for `--version` | command |
| The finished command checks and builds a package in a folder in which `node` and `npm` cannot be found. That the compiler can compile itself does not show this. | self |
| the compiler that Mojo built gives the same output as the one on Node, and the compiler built from that result gives the same output again | self |
