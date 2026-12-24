// What `mojo doc` says about a package, as rows.
// Not here: the form of the text (`json`), what a type means (`signatures`), a name as a name of Tsonic (`homes`).
// Design: LLD 06 section 3.
import { modulePath } from "./homes";
import { ObjectValue, Value, jsonOf } from "./json";

// `convention` is `imm`, `mut`, `var`, `deinit` or `ref`. `passing` is `pos`, `pos_or_kw`, `kw` or `implicit`.
export class DocInput {
    readonly name: string;
    readonly type: string;
    readonly convention: string;
    readonly passing: string;
    // Whether a call can leave it out.
    readonly given: boolean;

    constructor(row: ObjectValue) {
        this.name = row.text("name");
        this.type = row.text("type");
        this.convention = row.text("convention");
        this.passing = row.text("passingKind");
        this.given = row.text("default") !== "";
    }
}

// A type parameter and its bound: a trait, or the type of a value such as `Int`. One that is not `inferred` has to be written in a call.
export class DocParameter {
    readonly name: string;
    readonly bound: string;
    readonly inferred: boolean;

    constructor(row: ObjectValue) {
        this.name = row.text("name");
        this.bound = row.text("type");
        this.inferred = row.text("passingKind") === "inferred";
    }
}

// One overload of a function or a method.
export class DocFunction {
    readonly name: string;
    readonly signature: string;
    readonly inputs: DocInput[];
    readonly parameters: DocParameter[];
    // Empty if there is no result.
    readonly result: string;
    readonly raises: boolean;
    readonly waits: boolean;
    // A function of a struct without an object.
    readonly fixed: boolean;
    // The documentation.
    readonly text: string;

    constructor(name: string, row: ObjectValue) {
        this.name = name;
        this.signature = row.text("signature");
        let inputs: DocInput[] = [];
        for (const value of row.list("args")) {
            // The object that a constructor makes stands beside the inputs.
            if (is<ObjectValue>(value) && value.text("convention") !== "out") inputs.add(new DocInput(value));
        }
        this.inputs = move(inputs);
        let parameters: DocParameter[] = [];
        for (const value of row.list("parameters")) if (is<ObjectValue>(value)) parameters.add(new DocParameter(value));
        this.parameters = move(parameters);
        const result: borrow<ObjectValue | null> = row.object("returns");
        this.result = result === null ? "" : result.text("type");
        this.raises = row.truth("raises");
        this.waits = row.truth("async");
        this.fixed = row.truth("isStatic");
        this.text = `${row.text("summary")} ${row.text("description")}`;
    }
}

export class DocStruct {
    readonly name: string;
    readonly parameters: DocParameter[];
    // The names of its traits.
    readonly traits: string[];
    readonly functions: DocFunction[];

    constructor(row: ObjectValue) {
        this.name = row.text("name");
        let parameters: DocParameter[] = [];
        for (const value of row.list("parameters")) if (is<ObjectValue>(value)) parameters.add(new DocParameter(value));
        this.parameters = move(parameters);
        let traits: string[] = [];
        for (const value of row.list("parentTraits")) if (is<ObjectValue>(value)) traits.add(value.text("name"));
        this.traits = move(traits);
        this.functions = functionsOf(row);
    }
}

// `path` has points between its names, for example `std.math`.
export class DocModule {
    readonly path: string;
    readonly functions: DocFunction[];
    readonly structs: DocStruct[];

    constructor(path: string, row: ObjectValue) {
        this.path = path;
        this.functions = functionsOf(row);
        let structs: DocStruct[] = [];
        for (const value of row.list("structs")) if (is<ObjectValue>(value)) structs.add(new DocStruct(value));
        this.structs = move(structs);
    }
}

function functionsOf(row: ObjectValue): DocFunction[] {
    let result: DocFunction[] = [];
    for (const value of row.list("functions")) {
        if (!is<ObjectValue>(value)) continue;
        for (const overload of value.list("overloads")) if (is<ObjectValue>(overload)) result.add(new DocFunction(value.text("name"), overload));
    }
    return move(result);
}

function collect(row: ObjectValue, folder: string, modules: mut<DocModule[]>): void {
    const name = row.text("name");
    const path = folder === "" ? name : modulePath(folder, name);
    if (row.text("kind") === "module") modules.add(new DocModule(path, row));
    for (const value of row.list("modules")) if (is<ObjectValue>(value)) collect(value, path, modules);
    for (const value of row.list("packages")) if (is<ObjectValue>(value)) collect(value, path, modules);
}

// The modules of a package, in the order of the text.
export function documentOf(text: string): DocModule[] {
    const whole = jsonOf(text);
    let modules: DocModule[] = [];
    const row: borrow<ObjectValue | null> = whole.object("decl");
    if (row !== null) collect(row, "", modules);
    return move(modules);
}
