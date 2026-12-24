// Structure only: `documentOf` is a stub.
// Owns: the rows that `mojo doc` prints, and the reader for this one format. Fields that nobody uses are skipped.
// Not here: what a type means (`signatures`), a name as a name of Tsonic (`homes`).
// Design: LLD 06 section 3. Follow libraries/types.mjs of tsonic-js for its place in the order; that one reads declarations of TypeScript.
// Different in Mojo: a package or a compiled package gives the same rows without its source.
// Steps: 1. a reader for JSON with one position in the text: an object, an array, a text with its escapes, a number, a truth value, absence;
// 2. `module`, `struct`, `overload`: one function for each class below, each asks for its fields by name; 3. an unknown field is skipped.
// The fields as Mojo 1.3.0 writes them: `decl` { kind "package", name, modules } or { kind "module", ... }; module { name, functions, structs,
// traits, aliases }; function { name, overloads }; overload { signature, args, parameters, returns { type, path }, raises, async, isStatic,
// constraints, deprecated, summary, description }; argument { name, type, path, convention, passingKind, default, description }.
// Proved by: test/libraries.test.mjs, the document of the package `acme`.

// `convention` is `imm`, `mut`, `var`, `deinit`, `ref` or `out`. `passing` is `pos`, `pos_or_kw`, `kw`, `implicit` or a kind of `*args`.
export class DocInput {
    readonly name: string;
    readonly type: string;
    // Where the type is declared, for example `/std/collections/string/string/String`. `null` for `Self` and for a parameter.
    readonly path: string | null;
    readonly convention: string;
    readonly passing: string;
    readonly given: string | null;

    constructor(name: string, type: string, path: string | null, convention: string, passing: string, given: string | null) {
        this.name = name;
        this.type = type;
        this.path = path;
        this.convention = convention;
        this.passing = passing;
        this.given = given;
    }
}

// The type of a parameter is its bound: a trait, or the type of a value such as `Int`.
export class DocParameter {
    readonly name: string;
    readonly bound: string;
    readonly passing: string;

    constructor(name: string, bound: string, passing: string) {
        this.name = name;
        this.bound = bound;
        this.passing = passing;
    }
}

// What a function says about itself beside its types.
export class DocTraits {
    readonly raises: boolean;
    readonly waits: boolean;
    readonly fixed: boolean;
    // The text of a `where`. Empty without one.
    readonly condition: string;
    readonly deprecated: string;
    // The first sentence and the rest of the documentation.
    readonly text: string;

    constructor(raises: boolean, waits: boolean, fixed: boolean, condition: string, deprecated: string, text: string) {
        this.raises = raises;
        this.waits = waits;
        this.fixed = fixed;
        this.condition = condition;
        this.deprecated = deprecated;
        this.text = text;
    }
}

// One overload of a function or a method.
export class DocFunction {
    readonly name: string;
    readonly signature: string;
    readonly inputs: DocInput[];
    readonly parameters: DocParameter[];
    // `null` if there is no result.
    readonly result: string | null;
    readonly traits: DocTraits;

    constructor(name: string, signature: string, inputs: owned<DocInput[]>, parameters: owned<DocParameter[]>, result: string | null, traits: owned<DocTraits>) {
        this.name = name;
        this.signature = signature;
        this.inputs = move(inputs);
        this.parameters = move(parameters);
        this.result = result;
        this.traits = move(traits);
    }
}

export class DocStruct {
    readonly name: string;
    readonly parameters: DocParameter[];
    // The paths of the traits that it has.
    readonly traits: string[];
    readonly functions: DocFunction[];

    constructor(name: string, parameters: owned<DocParameter[]>, traits: owned<string[]>, functions: owned<DocFunction[]>) {
        this.name = name;
        this.parameters = move(parameters);
        this.traits = move(traits);
        this.functions = move(functions);
    }
}

// `path` has points between its names, for example `std.math`. A trait is a struct without a body.
export class DocModule {
    readonly path: string;
    readonly functions: DocFunction[];
    readonly structs: DocStruct[];
    readonly traits: DocStruct[];

    constructor(path: string, functions: owned<DocFunction[]>, structs: owned<DocStruct[]>, traits: owned<DocStruct[]>) {
        this.path = path;
        this.functions = move(functions);
        this.structs = move(structs);
        this.traits = move(traits);
    }
}

// The modules of a package, in the order of the text.
export function documentOf(text: string): DocModule[] { throw new Error("This target does not have it yet: libraries.documentOf"); }
