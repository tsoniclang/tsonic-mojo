// Structure only: `inputForm` and `resultForm` are stubs, `scalar` is the example.
// Owns: the form of a type of Mojo in Tsonic, for an input and for a result, with the conversion that it needs.
// Not here: whether a function can be described at all (`describe`), the call (`src/emit/library`).
// Design: LLD 06 section 5, the first table row by row. Follow libraries/forms.mjs of tsonic-js. Different in Mojo: both sides have the same
// types except `Int`, `UInt` and `StringSpan`, and an input says by its convention whether it is lent or moved.
// Steps: 1. scalars and `String`; 2. `Optional`, `List`, `Array`, `Tuple`, `Span` with their inputs; 3. a struct of a library by its path;
// 4. `ref[a] T` as `borrow<T, a>`, a copy for a number; 5. functions; 6. parameters and bounds. Every other text is an `Omission`.
// Proved by: test/libraries.test.mjs, one function of `acme` for each row of the table.
import { TypeText } from "./signatures";

// `text` is the type as Tsonic writes it. `conversion` is a function of Mojo that `emit/library` puts around the value, or empty.
export class Form {
    readonly text: string;
    readonly conversion: string;

    constructor(text: string, conversion: string) {
        this.text = text;
        this.conversion = conversion;
    }
}

// Why something is left out of a description, as a sentence for the user.
export class Omission {
    readonly reason: string;

    constructor(reason: string) { this.reason = reason; }
}

// `Int` is `int64` with a conversion. `null` for a type that is no scalar.
export function scalar(name: string): Form | null {
    if (name === "Int") return new Form("int64", "Int");
    if (name === "UInt") return new Form("uint64", "UInt");
    if (name === "Bool") return new Form("boolean", "");
    if (name === "String") return new Form("string", "");
    for (const known of ["Int8", "Int16", "Int32", "Int64", "UInt8", "UInt16", "UInt32", "UInt64", "Float32", "Float64"]) {
        if (name === known) return new Form(known.toLowerCase(), "");
    }
    return null;
}

// `convention` is that of `DocInput`.
export function inputForm(type: TypeText, convention: string): Form | Omission { throw new Error("This target does not have it yet: libraries.inputForm"); }

// The names of the inputs whose places the result can keep are in the origins of the type.
export function resultForm(type: TypeText): Form | Omission { throw new Error("This target does not have it yet: libraries.resultForm"); }
