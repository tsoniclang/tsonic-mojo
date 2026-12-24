// Structure only: every case is a line without code.
// Owns: the form of each type and each loan, asked of `src/layout` without Mojo.
// Not here: whether the form works (`cases`, `programs`).
// Design: LLD 02 section 2 and LLD 03 section 2, one case for each row of their tables. Follow test/layout.test.mjs of tsonic-js.
// Steps: 1. a client as test/output/client.ts, which gives the label of `loanForm`, `typeName`, `constantHome`; 2. small sources and their labels.
import test from "node:test";

for (const title of [
    "a class with only numbers is copied by its bits, one with a text is not",
    "a union of a type and absence is `Optional`, every other one has a struct with a tag",
    "the tag of an arm is the same in every union",
    "a loan of a number for reading is a copy, one for change a pointer",
    "a loan of a slice is the slice, a loan of an interface value has two pointers",
    "a field that closes a circle lies in a block of its own",
    "a type with a hook is planned, and so is everything that contains it",
    "a constant of numbers is `comptime`, one with a text of the program is made once",
]) test.todo(title);
