import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { TextIndex } from "@base/text-index";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { ExternalId, InstanceId, ModuleConstantId } from "@core/key";
import type { Origin } from "@core/origin";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/program";
import type { ModuleId } from "@source/project";
import type { TypeId } from "@types/type-rows";
import { typeName } from "../layout/shape.js";
import { concat, decimal } from "../platform/format.js";
import type { RuntimeName } from "../runtime/catalog.js";
import { type RuntimeFiles, runtimeModule } from "../runtime/files.js";
import { siteOf } from "../selection/diagnostic.js";
import type { OutputNames } from "../selection/names.js";
import { Binding } from "../tree/binding.js";
import { type Expression, Invoke, Reference } from "../tree/expression.js";
import type { Intrinsic, NumberName } from "../tree/intrinsic.js";
import { Import, type Item } from "../tree/item.js";
import { TextLiteral } from "../tree/literal.js";
import type { Run } from "../tree/run.js";
import { Tree } from "../tree/tree.js";
import { Type } from "../tree/type.js";
import type { RuntimeFile } from "../runtime/catalog.js";

// One output module while it is written: its tree, and a binding for everything that a body refers to.
export class Link {
    tree: Tree;
    readonly program: borrow<Program, program>;
    readonly names: borrow<OutputNames, names>;
    private readonly module: ModuleId;
    private imports: List<Import>;
    private items: List<Item>;
    private runtimeNames: TextIndex;
    private runtimeBindings: IdList<Binding>;
    private runtimeFiles: List<RuntimeFile>;
    // By row: one more than its binding, or zero.
    private instances: Uint32Vector;
    private constants: Uint32Vector;
    private externals: Uint32Vector;
    // By type of the program: one more than the type of the output, or zero.
    private types: Uint32Vector;
    private readonly nothing: Run<Type>;

    constructor(program: Program, names: OutputNames, module: ModuleId) {
        this.tree = new Tree();
        this.program = program;
        this.names = names;
        this.module = module;
        this.imports = createList<Import>();
        this.items = createList<Item>();
        this.runtimeNames = new TextIndex(0xffff_fff0);
        this.runtimeBindings = new IdList<Binding>();
        this.runtimeFiles = createList<RuntimeFile>();
        this.instances = zeros(program.rows.instances.count());
        this.constants = zeros(program.rows.moduleConstants.count());
        this.externals = zeros(program.rows.externals.count());
        this.types = zeros(program.types.count());
        this.nothing = this.tree.types.run(new IdList<Type>());
    }

    item(this: mut<Link>, item: Item): void { appendRow(this.items, item); }

    private use(this: mut<Link>, module: string, name: string, wanted: string): Id<Binding> {
        const binding = this.tree.bindings.add(new Binding(wanted));
        appendRow(this.imports, new Import(module, name, binding));
        return binding;
    }

    // A function, a type or a constant of the runtime.
    runtime(this: mut<Link>, needed: RuntimeName): Id<Binding> {
        const position = this.runtimeNames.intern(needed.name);
        if (position === null) throw new Error("Too many names of the runtime");
        if (position < this.runtimeBindings.count()) return this.runtimeBindings.at(position);
        const binding = this.use(runtimeModule(needed.file), needed.name, needed.name);
        this.runtimeBindings.append(binding);
        appendRow(this.runtimeFiles, needed.file);
        return binding;
    }

    // Whether the value is a call of this function of the runtime.
    calls(value: Id<Expression>, called: RuntimeName): boolean {
        const row = this.tree.expressions.at(value);
        const callee = is<Invoke>(row) ? this.tree.expressions.at(row.callee) : row;
        const known = this.runtimeNames.lookup(called.name);
        return is<Reference>(callee) && known !== null && callee.binding.same(this.runtimeBindings.at(known));
    }

    // The own binding of a module for something of this or another module.
    private own(this: mut<Link>, module: ModuleId, name: string): Id<Binding> {
        if (module.same(this.module)) return this.tree.bindings.add(new Binding(name));
        const path = this.names.modules.path(module);
        return this.use(path, name, name);
    }

    instance(this: mut<Link>, id: InstanceId): Id<Binding> {
        const known = this.instances.at(id.position);
        if (known !== 0) return new Id<Binding>(known - 1);
        const module = this.program.rows.instances.at(id).module;
        const name = this.names.instance(id);
        const binding = this.own(module, name);
        this.instances.replace(id.position, binding.position + 1);
        return binding;
    }

    constant(this: mut<Link>, id: ModuleConstantId): Id<Binding> {
        const known = this.constants.at(id.position);
        if (known !== 0) return new Id<Binding>(known - 1);
        const module = this.program.rows.moduleConstants.at(id).module;
        const name = this.names.constant(id);
        const binding = this.own(module, name);
        this.constants.replace(id.position, binding.position + 1);
        return binding;
    }

    // The function behind one without a body.
    external(this: mut<Link>, id: ExternalId): Id<Binding> {
        const known = this.externals.at(id.position);
        if (known !== 0) return new Id<Binding>(known - 1);
        const target = this.names.functions.at(id);
        const wanted = this.program.rows.externals.at(id).name;
        const binding = this.use(target.module, target.name, wanted);
        this.externals.replace(id.position, binding.position + 1);
        return binding;
    }

    // A type without parts.
    plain(this: mut<Link>, name: Intrinsic | NumberName): Id<Type> { return this.tree.types.add(new Type(name, this.nothing)); }

    type(this: mut<Link>, id: TypeId): Id<Type> {
        const known = this.types.at(id.position);
        if (known !== 0) return new Id<Type>(known - 1);
        const name = typeName(this.program, id);
        const type = is<Intrinsic>(name) ? this.plain(name) : this.runtimeType(name);
        this.types.replace(id.position, type.position + 1);
        return type;
    }

    runtimeType(this: mut<Link>, name: RuntimeName): Id<Type> {
        const binding = this.runtime(name);
        return this.tree.types.add(new Type(binding, this.nothing));
    }

    // Where something is in the source, as a failure names it: `main.ts:3:9`.
    place(this: mut<Link>, origin: Origin): Id<Expression> {
        const site = siteOf(this.program, origin);
        const line = concat(concat(site.path, ":"), decimal(site.line));
        return this.tree.expressions.add(new TextLiteral(concat(concat(line, ":"), decimal(site.column))));
    }

    // The whole module: imports first, then everything else in the order in which it was added.
    finish(this: mut<Link>, files: mut<RuntimeFiles>): void {
        for (let position: uint32 = 0; position < rowCount(this.runtimeFiles); position += 1) files.use(rowAt(this.runtimeFiles, position));
        for (let position: uint32 = 0; position < rowCount(this.imports); position += 1) {
            const row = rowAt(this.imports, position);
            this.tree.items.add(row);
        }
        for (let position: uint32 = 0; position < rowCount(this.items); position += 1) {
            const row = rowAt(this.items, position);
            this.tree.items.add(row);
        }
    }
}
