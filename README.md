# tsonic-mojo

The target Mojo of the language [Tsonic](https://github.com/tsoniclang/tsonic). The shared compiler checks a program and gives it as rows. This repository turns them into modules of Mojo, which `mojo build` makes into a native program.

The [high-level design](docs/design/HLD.md) says what the backend is, and its [section 6](docs/design/HLD.md#6-state) what exists. [work.md](docs/work.md) has the commands and the open points.

## Requirements

- Mojo 1.3.0. The path of the program `mojo` is taken from `PATH`, or from the variable `TSONIC_MOJO`.
- Node 26.13.1, for building and testing this repository. The finished command does not need it.
- These repositories beside this one. Use the three revisions in the commands below together.

## Build and test

In an empty folder:

    git clone https://github.com/tsoniclang/tsonic && git -C tsonic checkout b4bf04db691062070e24ea19504280909eed6ddd
    git clone https://github.com/tsoniclang/tsonic-js && git -C tsonic-js checkout e0d43df62ae74492fe3ec879a0cdb5cbe18e268d
    git clone https://github.com/tsoniclang/node-js && git -C node-js checkout 32cd32e48d6edaa8f99238ca4bf50990e290c518
    git clone https://github.com/tsoniclang/tsonic-mojo
    for name in tsonic tsonic-js node-js; do (cd $name && npm ci --ignore-scripts && npm run build --if-present); done
    cd tsonic-mojo
    npm ci --ignore-scripts
    npm test
