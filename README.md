# tsonic-mojo

The target Mojo of the language [Tsonic](https://github.com/tsoniclang/tsonic). The shared compiler checks a program and gives it as rows. This repository turns them into modules of Mojo, which `mojo build` makes into a native program.

The [high-level design](docs/design/HLD.md) says what the backend is, and its [section 6](docs/design/HLD.md#6-state) what exists. [work.md](docs/work.md) has the commands and the open points.

## Requirements

- Mojo 1.3.0. The path of the program `mojo` is taken from `PATH`, or from the variable `TSONIC_MOJO`.
- Node 22.18 or newer, for building and testing this repository. The finished command does not need it.
- These repositories beside this one. The tests passed with these commits:

| Repository | Commit | For |
| --- | --- | --- |
| [tsonic](https://github.com/tsoniclang/tsonic) | `c4400c119` | the shared compiler and the shared cases |
| [tsonic-js](https://github.com/tsoniclang/tsonic-js) | `63df30b` | the tests build the command with it, so that it runs on Node |
| [node-js](https://github.com/tsoniclang/node-js) | `508ef97` | `node:` for that command |

## Build and test

In an empty folder:

    git clone https://github.com/tsoniclang/tsonic && git -C tsonic checkout c4400c119
    git clone https://github.com/tsoniclang/tsonic-js && git -C tsonic-js checkout 63df30b
    git clone https://github.com/tsoniclang/node-js && git -C node-js checkout 508ef97
    git clone https://github.com/tsoniclang/tsonic-mojo
    for name in tsonic tsonic-js node-js; do (cd $name && npm ci && npm run build --if-present); done
    cd tsonic-mojo
    npm ci
    npm test
