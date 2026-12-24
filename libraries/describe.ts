// Structure only: `Reader.read` is a stub. A name of a Mojo package gets a finding and never a wrong description.
// Owns: the description of the names that a program imports from Mojo packages, as rows, and what is left out with its reason.
// Not here: the calls of the shared command (`command/describe`), the form of a single type (`forms`).
// Design: LLD 06 sections 4 to 6. Follow libraries/describe.mjs of tsonic-js. Different in Mojo: a package is read once as a whole, and the
// facts come from the signature: `raises`, the conventions, the origins.
// Steps: 1. `find`, `documentation`, `documentOf` for each package once; 2. functions with scalars and texts: `item`, facts `fails`, `writes`, `keeps`,
// `requires`; 3. their links; 4. structs as types with members, release and constructors; 5. overloads, generics, omissions; 6. loops.
// Proved by: test/libraries.test.mjs, the description of `acme` as a text.
import { find } from "./find";
import { NativeLink } from "./links";
import { searched } from "./tool";

// A fact about a function or one of its inputs: the inputs of `Answer.fact`.
export class DescribedFact {
    readonly subject: string;
    readonly position: uint32;
    readonly name: string;
    readonly value: string;

    constructor(subject: string, position: uint32, name: string, value: string) {
        this.subject = subject;
        this.position = position;
        this.name = name;
        this.value = value;
    }
}

export class DescribedMember {
    readonly id: string;
    readonly native: string;
    // The declaration as Tsonic writes it.
    readonly text: string;
    readonly facts: DescribedFact[];

    constructor(id: string, native: string, text: string, facts: owned<DescribedFact[]>) {
        this.id = id;
        this.native = native;
        this.text = text;
        this.facts = move(facts);
    }
}

// A function, or a type with its members.
export class DescribedItem {
    readonly name: string;
    readonly type: boolean;
    readonly own: DescribedMember;
    readonly members: DescribedMember[];

    constructor(name: string, type: boolean, own: owned<DescribedMember>, members: owned<DescribedMember[]>) {
        this.name = name;
        this.type = type;
        this.own = move(own);
        this.members = move(members);
    }
}

// A name that is left out. `owner` is the id of its type, or `null`.
export class DescribedOmission {
    readonly id: string;
    readonly owner: string | null;
    readonly name: string;
    readonly reason: string;

    constructor(id: string, owner: string | null, name: string, reason: string) {
        this.id = id;
        this.owner = owner;
        this.name = name;
        this.reason = reason;
    }
}

// `instance` is the package with its version, and `content` changes with its files.
export class DescribedModule {
    readonly instance: string;
    readonly module: string;
    readonly content: string;
    readonly items: DescribedItem[];
    readonly omissions: DescribedOmission[];

    constructor(instance: string, module: string, content: string, items: owned<DescribedItem[]>, omissions: owned<DescribedOmission[]>) {
        this.instance = instance;
        this.module = module;
        this.content = content;
        this.items = move(items);
        this.omissions = move(omissions);
    }
}

// Where a name was looked for without a result.
export class NotFound {
    readonly reason: string;

    constructor(reason: string) { this.reason = reason; }
}

export class Reader {
    // The links of everything that was described.
    links: NativeLink[];

    constructor() { this.links = []; }

    // The module that a program imports, with the names that it uses and the types that these need.
    read(this: mut<Reader>, folder: string, specifier: string, names: string[]): DescribedModule | NotFound {
        const folders = searched(folder);
        const found = find(specifier, folders);
        if (found === null) return new NotFound(folders.count === 0 ? "There is no environment of pixi here." : `No package in ${folders.join(", ")} has this name.`);
        return new NotFound(`This target cannot read Mojo packages yet. The package is ${found.path}.`);
    }
}
