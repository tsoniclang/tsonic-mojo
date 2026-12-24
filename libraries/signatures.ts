// Structure only: `typeText` and `originText` are stubs.
// Owns: the text of a type, an origin or a condition as a tree.
// Not here: which type of Tsonic it is (`forms`).
// Design: LLD 06 section 3, last table. Follow libraries/signatures.mjs of tsonic-js. Different in Mojo: `mojo doc` gives types as texts, so
// this file has a small parser; tsonic-js asks the compiler of TypeScript.
// Steps: 1. the words: names with points, numbers, texts, `[`, `]`, `(`, `)`, `,`, `=`, `->`, `*`; 2. `typeText`; 3. `originText`:
// `origin_of(self.data)`, a name, `_`; 4. `def(Int) raises thin -> Int`. A text with anything else gives `null`.
// Proved by: test/libraries.test.mjs: every type in the documentation of `std` is read or has a listed reason.

// `Span[UInt8, origin_of(self.data)]`. `inputs` are types, origins and values in brackets, in their order.
export class NamedText {
    readonly name: string;
    readonly inputs: TypeText[];

    constructor(name: string, inputs: owned<TypeText[]>) {
        this.name = name;
        this.inputs = move(inputs);
    }
}

// `ref[a] T`. The places are what the origin names, for example `self.data`.
export class ReferenceText {
    readonly origins: string[];
    readonly type: TypeText;

    constructor(origins: owned<string[]>, type: owned<TypeText>) {
        this.origins = move(origins);
        this.type = move(type);
    }
}

export class FunctionText {
    readonly inputs: TypeText[];
    readonly result: TypeText | null;
    readonly raises: boolean;

    constructor(inputs: owned<TypeText[]>, result: owned<TypeText | null>, raises: boolean) {
        this.inputs = move(inputs);
        this.result = move(result);
        this.raises = raises;
    }
}

// `origin_of(self.data)`, or a value between brackets such as `3`.
export class OriginText {
    readonly places: string[];

    constructor(places: owned<string[]>) { this.places = move(places); }
}

export class ValueText {
    readonly text: string;

    constructor(text: string) { this.text = text; }
}

export type TypeText = NamedText | ReferenceText | FunctionText | OriginText | ValueText;

// `null` if the text has a form that is not known.
export function typeText(text: string): TypeText | null { throw new Error("This target does not have it yet: libraries.typeText"); }

// The places in an origin. `null` if it is not known where the loan comes from.
export function originText(text: string): string[] | null { throw new Error("This target does not have it yet: libraries.originText"); }
