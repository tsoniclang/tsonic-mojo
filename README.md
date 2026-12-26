# tsonic-mojo

Compile a [Tsonic](https://github.com/tsoniclang/tsonic) program to a native
executable with Mojo. The resulting program runs without Node.js.

## Fixed sizes

The compiler works out [array sizes and static arguments](https://github.com/tsoniclang/tsonic/blob/main/docs/handbook/compile-time/static.md) before emission. A construction can use an expression such as `new int32[twice(4)]()`. In a type or between angle brackets give the calculation a name.

## Tasks

A stand-alone task call runs in the background on its thread. On normal return the loop continues until those tasks complete. A task kept in a variable closes immediately when its owner releases it. See [tasks and threads](docs/design/lld/05-tasks-and-threads.md).

## Install and run a program

Create `pixi.toml` in an empty directory. Replace `file:///path/to/channel`
with the absolute URL of a channel containing the packages. This example
uses Linux x64 with glibc 2.38 or later.

```toml
[workspace]
name = "app"
channels = ["file:///path/to/channel", "https://conda.modular.com/max", "conda-forge"]
platforms = [{ subdir = "linux-64", glibc = "2.38" }]

[dependencies]
tsonic-mojo = "*"
mojo = "==1.3.0"

[tasks]
build = "tsonic-mojo build && mojo build -I out/mojo out/mojo/start.mojo -o app"
```

```sh
pixi install
pixi run tsonic-mojo new
```

Replace `src/main.ts` with this program.

```ts
function double(n: int32): int32 {
    return n * 2;
}

export function main(): void {
    if (double(21) !== 42) throw new Error("Unexpected result");
}
```

Build the program and run it.

```sh
pixi run tsonic-mojo check
pixi run build
./app
```

The program exits without printing anything on success. The `build`
task generates Mojo source under `out/mojo` and compiles it into `app`.
When you change the output folder, also update both paths in the task.

For the compiler and target design, see the [overview](docs/design/HLD.md)
and [current state](docs/design/HLD.md#6-state).

## Requirements

The native command package for Linux x64 requires glibc 2.38 or later.
On the release build host the linker selects `fmod@GLIBC_2.38` from
the system math library. A new project declares this minimum in
`pixi.toml` so that the solver selects compatible packages.

The repository build and tests use the following tools.

- Mojo 1.3.0. The path of the program `mojo` is taken from `PATH`, or from the variable `TSONIC_MOJO`.
- Node 26.13.1, for building and testing this repository. The finished command does not need it.
- These repositories beside this one. Use the three revisions in the commands below together.

## Build and test

Start in an empty folder.

    git clone https://github.com/tsoniclang/tsonic && git -C tsonic checkout f7b831b2eb6148515f61e49ceabfcee1bd98af31
    git clone https://github.com/tsoniclang/tsonic-js && git -C tsonic-js checkout fe5d6e442cce6d54d7a3657a0388b98c74615784
    git clone https://github.com/tsoniclang/node-js && git -C node-js checkout 245eb5ce70285f685961a0cc22002376f298de7f
    git clone https://github.com/tsoniclang/tsonic-mojo
    for name in tsonic tsonic-js node-js; do (cd $name && npm ci --ignore-scripts && npm run build --if-present); done
    cd tsonic-mojo
    npm ci --ignore-scripts
    npm test

## Test installation with Pixi

Use Pixi 0.87.0 on Linux x64 with `readelf` and `ldd` available. Run the
following from this checkout after `scripts/native-command.mjs` has made
a new installation directory. Replace `INSTALL` with that directory.

    node scripts/pixi.mjs INSTALL ../globals-mojo ../node-mojo ../libs/json

The installation was checked with [globals-mojo `253342a170`](https://github.com/tsoniclang/globals-mojo/tree/253342a1700e0fafd2d5df8b0b2dd944dbbf3fd5), [node-mojo `1b87215b16`](https://github.com/tsoniclang/node-mojo/tree/1b87215b166569d748f2b5855527c24c980e4207) and [libs `99e965fbc9`](https://github.com/tsoniclang/libs/tree/99e965fbc987b9bce9fe6f34da787cf39dead07d).

The test uses conda-forge to install rattler-build in a separate
workspace. It builds four packages into one local channel under `.temp`,
installs the command in an empty environment and uses it to create two
projects. It compiles and runs the JSON example and a program that uses
both providers. The test prints the working directory and keeps the
channel and projects there. It does not upload packages.

To use the local packages in another project, put the channel first in
the channels of `pixi.toml`. Use its absolute `file://` URL, ending in
`/channel`. Add `json`, `globals-mojo` or `node-mojo` under
`[dependencies]` and run `pixi install`. The imports are
`@tsonic/json`, `js:globals` or `js:intl`, and `node:` module names.
