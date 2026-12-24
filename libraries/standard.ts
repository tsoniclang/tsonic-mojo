// Structure only: the list has no row, so every function of Mojo's own library needs an acknowledgement.
// Owns: the functions of Mojo's own library that need nothing, for the pinned version, each with the sentence that says so.
// Not here: anything about other packages. A package states this in its own rules.
// Design: LLD 06 section 6, "Who states that a call needs nothing". tsonic-js has no such file: a call of JavaScript cannot break memory.
// Steps: 1. a row for a function whose documentation says that it is checked or has a result for every input; 2. its test at the limits, with
// `-O0`, `-O3` and `-O3 -D ASSERT=none`. The first candidates are `atof`, `atol`, `std.os.path.exists`.
// Proved by: test/libraries.test.mjs, one test for each row.

export const pinned = "1.3.0";

export class SafeFunction {
    // The id of `homes`, with the full signature.
    readonly id: string;
    // The sentence of the documentation, and its page.
    readonly sentence: string;
    readonly page: string;

    constructor(id: string, sentence: string, page: string) {
        this.id = id;
        this.sentence = sentence;
        this.page = page;
    }
}

const rows: SafeFunction[] = [];

// Whether a call of this function needs no acknowledgement. With another version of Mojo the list says nothing.
export function needsNothing(id: string, version: string): boolean {
    if (version !== pinned) return false;
    for (const row of rows) if (row.id === id) return true;
    return false;
}
