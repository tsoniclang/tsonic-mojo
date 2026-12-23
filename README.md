# tsonic-mojo

The target Mojo of the language [Tsonic](https://github.com/tsoniclang/tsonic). The shared compiler checks a program and gives it as rows. This repository turns them into modules of Mojo, which `mojo build` makes into a native program.

State: in work. The design is in [docs/design](docs/design/README.md). The files that do not exist yet are marked in the list of [output.md](docs/design/output.md), section 1, and the order of the work is in [work.md](docs/design/work.md).

## Requirements

- Mojo 1.3.0. The path of the program `mojo` is taken from `PATH`, or from the variable `MOJO`.
- Node 22.18 or newer, for building this repository. It goes away when the compiler is compiled with this target.
- The repository `tsonic` beside this one.

## Build and test

    npm install
    npm test
