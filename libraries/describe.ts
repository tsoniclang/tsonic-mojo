// The description of the names that a program imports from Mojo packages, and what is left out with its reason.
// Not here: the calls of the shared command (`command/describe`), what one overload is in Tsonic (`overloads`).
// Design: LLD 06 sections 4 to 6.
import { DocFunction, DocModule, documentOf } from "./document";
import { find, versionOf } from "./find";
import { Omission } from "./forms";
import { freeName, functionId } from "./homes";
import { NativeLink } from "./links";
import { Overload, overloadsOf } from "./overloads";
import { needsNothing } from "./standard";
import { contentOf, documentation, searched, version } from "./tool";

// A function: its text in Tsonic, whether it can fail, which inputs it changes, and what a program has to acknowledge, or `null`.
export class DescribedFunction {
    readonly id: string;
    readonly name: string;
    readonly native: string;
    readonly text: string;
    readonly fails: boolean;
    readonly changes: boolean[];
    readonly condition: string | null;

    constructor(id: string, name: string, native: string, text: string, fails: boolean, changes: owned<boolean[]>, condition: string | null) {
        this.id = id;
        this.name = name;
        this.native = native;
        this.text = text;
        this.fails = fails;
        this.changes = move(changes);
        this.condition = condition;
    }
}

export class DescribedOmission {
    readonly id: string;
    readonly name: string;
    readonly reason: string;
    // The number of inputs if no value of a program fits one of them. Otherwise nothing is known, and any call can mean it.
    readonly apart: uint32 | null;

    constructor(id: string, name: string, reason: string, apart: uint32 | null) {
        this.id = id;
        this.name = name;
        this.reason = reason;
        this.apart = apart;
    }
}

// `instance` is the package with its version, and `content` changes with its files.
export class DescribedModule {
    readonly instance: string;
    readonly module: string;
    readonly content: string;
    functions: DescribedFunction[];
    omissions: DescribedOmission[];

    constructor(instance: string, module: string, content: string) {
        this.instance = instance;
        this.module = module;
        this.content = content;
        this.functions = [];
        this.omissions = [];
    }
}

// Why a name of a module means nothing.
export class NotFound {
    readonly reason: string;

    constructor(reason: string) { this.reason = reason; }
}

// A package that was read.
class Library {
    readonly path: string;
    readonly version: string;
    readonly content: string;
    readonly modules: DocModule[];

    constructor(path: string, version: string, content: string, modules: owned<DocModule[]>) {
        this.path = path;
        this.version = version;
        this.content = content;
        this.modules = move(modules);
    }

    // The positions of the modules in which a name of `specifier` can stand: the module itself, or those directly inside.
    homes(specifier: string, name: string): uint32[] {
        let result: uint32[] = [];
        for (let position: uint32 = 0; position < this.modules.count; position += 1) {
            const path = this.modules[position].path;
            if (path !== specifier && !inside(path, specifier)) continue;
            for (const row of this.modules[position].functions) {
                if (row.name !== name) continue;
                if (path === specifier) return [position];
                result.add(position);
                break;
            }
        }
        return move(result);
    }

    // Whether the package has a module or a folder with this name.
    has(specifier: string): boolean {
        for (const module of this.modules) if (module.path === specifier || module.path.startsWith(`${specifier}.`)) return true;
        return false;
    }

    structed(specifier: string, name: string): boolean {
        for (const module of this.modules) {
            if (module.path !== specifier && !inside(module.path, specifier)) continue;
            for (const row of module.structs) if (row.name === name) return true;
        }
        return false;
    }
}

function inside(path: string, folder: string): boolean {
    return path.startsWith(`${folder}.`) && path.split(".").count === folder.split(".").count + 1;
}

function condition(module: string, row: DocFunction, version: string): string {
    const documented = row.text.trim() === "" ? "" : ` Its documentation says: "${row.text.split("\n").join(" ").trim()}"`;
    const end = row.signature.split("def ").join(`${module}.`);
    return `${end}, ${version}: Mojo does not state whether this call is safe.${documented} By unsafe you state for these inputs that the call uses `
        + "only memory that it may use, that the library keeps no input after it has returned, and that its result can be released at any later time.";
}

export class Reader {
    // The links of everything that was described.
    links: NativeLink[];
    private libraries: Map<string, Library>;
    private described: Set<string>;

    constructor() {
        this.links = [];
        this.libraries = new Map<string, Library>();
        this.described = new Set<string>();
    }

    // The module that a program imports, with the names that it uses and that were not asked for before.
    read(this: mut<Reader>, folder: string, specifier: string, names: string[]): DescribedModule | NotFound {
        const folders = searched(folder);
        const found = find(specifier, folders);
        if (found === null) return new NotFound(folders.count === 0 ? "There is no environment of pixi here." : `No package in ${folders.join(", ")} has this name.`);
        if (!this.libraries.has(found.path)) {
            const own = found.name === "std" ? version(folder) : versionOf(folder, found.name);
            try {
                this.libraries.set(found.path, new Library(found.path, own, contentOf(found.path), documentOf(documentation(folder, found.path, ""))));
            } catch (error) {
                return new NotFound(`Mojo cannot read ${found.path}. ${error.message}`);
            }
        }
        const library: borrow<Library> = this.libraries[found.path];
        if (!library.has(specifier)) return new NotFound(`The package ${found.path} has no module ${specifier}.`);
        let module = new DescribedModule(library.version === "" ? found.name : `${found.name}@${library.version}`, specifier, library.content);
        for (const name of names) {
            if (this.described.add(`${specifier}#${name}`)) describe(library, specifier, name, module, this.links);
        }
        return move(module);
    }
}

// Everything that a name stands for.
function describe(library: Library, specifier: string, name: string, module: mut<DescribedModule>, links: mut<NativeLink[]>): void {
    const homes = library.homes(specifier, name);
    if (homes.count !== 1) {
        if (homes.count > 1) module.omissions.add(new DescribedOmission(`${specifier}#${name}`, name, "several modules of the package have it", null));
        else if (library.structed(specifier, name)) module.omissions.add(new DescribedOmission(`${specifier}#${name}`, name, "it is a struct. A class in a native file can use it", null));
        return;
    }
    const home: borrow<DocModule> = library.modules[homes[0]];
    // By the types of the inputs: the row that is described. One without a conversion comes first.
    let known = new Set<string>();
    for (const converts of [false, true]) {
        for (const row of home.functions) {
            if (row.name !== name) continue;
            const overloads = overloadsOf(row);
            if (is<Omission>(overloads)) {
                if (!converts) module.omissions.add(new DescribedOmission(functionId(home.path, row.signature, "omitted"), freeName(name), overloads.reason, overloads.apart ? row.inputs.count : null));
                continue;
            }
            for (const overload of overloads) {
                if (overload.converts() !== converts || !known.add(overload.form)) continue;
                add(library, home.path, row, overload, module, links);
            }
        }
    }
}

function add(library: Library, home: string, row: DocFunction, overload: Overload, module: mut<DescribedModule>, links: mut<NativeLink[]>): void {
    const id = functionId(home, row.signature, overload.form);
    const safe = needsNothing(home, row.signature, library.version);
    const name = freeName(row.name);
    let changes: boolean[] = [];
    for (const change of overload.changes) changes.add(change);
    let conversions: string[] = [];
    for (const conversion of overload.conversions) conversions.add(conversion);
    module.functions.add(new DescribedFunction(id, name, `${home}.${row.name}`, `export declare function ${name}${overload.text};`, row.raises,
        move(changes), safe ? null : condition(home, row, library.version)));
    links.add(new NativeLink(id, home, "", row.name, move(conversions), row.raises, false, ""));
}
