# tsonic-mojo

The target Mojo of the language [Tsonic](https://github.com/tsoniclang/tsonic). The shared compiler checks a program and gives it as rows. This repository turns them into modules of Mojo, which `mojo build` makes into a native program.

State: in work. The [high-level design](docs/design/HLD.md) says what the backend is, and its [section 6](docs/design/HLD.md#6-state) what exists. The order of the work is in [work.md](docs/work.md).

## Requirements

- Mojo 1.3.0. The path of the program `mojo` is taken from `PATH`, or from the variable `TSONIC_MOJO`.
- Node 22.18 or newer, for building this repository. It goes away when the compiler is compiled with this target.
- The repository `tsonic` beside this one.

## Build and test

    npm install
    npm test
