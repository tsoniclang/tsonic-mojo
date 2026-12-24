// Structure only: every case is a line without code. The package `acme` is there.
// Owns: the descriptions of Mojo packages, their calls, and the calls at the limits for `libraries/standard`.
// Design: LLD 06 section 12. Follow test/libraries.test.mjs of tsonic-js.
// Steps: 1. a program in Tsonic that calls `libraries` and prints the rows, built as test/command.test.mjs builds the command; 2. the text of the
// description of `acme` beside it; 3. a program that calls each function; 4. each row of `standard` with -O0, -O3 and -O3 -D ASSERT=none.
import test from "node:test";

for (const title of [
    "the rows of `mojo doc` for `acme`: functions, overloads, a struct, a trait, a constant",
    "every type in the documentation of `std` is read or left out with a reason",
    "the description of `acme` has one item for each form of the table",
    "a call with `Int`, `String`, `Optional` and a list gives the right result",
    "an error of a library arrives with its text and our place",
    "what cannot be described is left out with its reason",
    "each function of `standard` gives the documented result at its limits in three builds",
]) test.todo(title);
