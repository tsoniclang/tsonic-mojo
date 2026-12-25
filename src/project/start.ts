import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { newLoopName } from "../emit/frames.js";
import { printModule } from "../printer/module.js";
import { runtimeEndprogram, runtimeFinish, runtimeLoop, type RuntimeName, runtimeReport } from "../runtime/catalog.js";
import { type RuntimeFiles, runtimeModule } from "../runtime/files.js";
import { framesModule } from "../selection/frames.js";
import { Binding } from "../tree/binding.js";
import type { Block } from "../tree/block.js";
import { type Expression, Invoke, Reference, Take } from "../tree/expression.js";
import { FunctionItem, Import } from "../tree/item.js";
import { TextLiteral } from "../tree/literal.js";
import { type Parameter, Routine } from "../tree/routine.js";
import { Evaluate, Handler, Protect, Requirement, type Statement, Variable } from "../tree/statement.js";
import { Tree } from "../tree/tree.js";
import { Outcome, Type } from "../tree/type.js";
import { MojoFile } from "./files.js";
import type { MojoExport } from "./manifest.js";
import { buildFlag } from "./options.js";

const startPath = "start.mojo";

// A failure that reaches the entry. Only the first thread reports an unhandled error.
function failed(tree: mut<Tree>, files: mut<RuntimeFiles>, loop: Id<Binding> | null, end: Id<Binding> | null, error: Id<Binding>): Block {
    let statements = new IdList<Statement>();
    if (loop !== null && end !== null) {
        const callee = tree.expressions.add(new Reference(end));
        let inputs = new IdList<Expression>();
        const owner = tree.expressions.add(new Reference(loop));
        inputs.append(tree.expressions.add(new Take(owner)));
        const value = tree.expressions.add(new Reference(error));
        inputs.append(tree.expressions.add(new Take(value)));
        const run = tree.expressions.run(inputs);
        const sent = tree.expressions.add(new Invoke(callee, run, false));
        statements.append(tree.addStatement(new Evaluate(sent, true)));
    } else {
        const report = runtime(tree, files, runtimeReport);
        const handler = call(tree, report, error, false);
        statements.append(tree.addStatement(handler));
    }
    return tree.block(statements);
}

function call(tree: mut<Tree>, callee: Id<Binding>, input: Id<Binding> | null, consume: boolean): Statement {
    const target = tree.expressions.add(new Reference(callee));
    let inputs = new IdList<Expression>();
    if (input !== null) {
        const value = tree.expressions.add(new Reference(input));
        inputs.append(consume ? tree.expressions.add(new Take(value)) : value);
    }
    const run = tree.expressions.run(inputs);
    return new Evaluate(tree.expressions.add(new Invoke(target, run, false)), true);
}

function link(tree: mut<Tree>, module: string, name: string, wanted: string): Id<Binding> {
    const binding = tree.bindings.add(new Binding(wanted));
    tree.items.add(new Import(module, name, binding));
    return binding;
}

function runtime(tree: mut<Tree>, files: mut<RuntimeFiles>, target: RuntimeName): Id<Binding> {
    files.use(target.file);
    return link(tree, runtimeModule(target.file), target.name, target.name);
}

// What the start has to know about the entry of the program.
export class Entrance implements ImplicitlyCopyable {
    readonly main: MojoExport;
    // Whether it gives a task, and whether it needs the loop.
    readonly waits: boolean;
    readonly looped: boolean;
    // Whether the program has the module with its frames.
    readonly frames: boolean;
    // Where it is in the source.
    readonly place: string;

    constructor(main: MojoExport, waits: boolean, looped: boolean, frames: boolean, place: string) {
        this.main = main;
        this.waits = waits;
        this.looped = looped;
        this.frames = frames;
        this.place = place;
    }
}

// var loop = newloop(), or Loop() for a program without frames.
function makeLoop(tree: mut<Tree>, files: mut<RuntimeFiles>, frames: boolean, loop: Id<Binding>): Statement {
    const type = runtime(tree, files, runtimeLoop);
    const maker = frames ? link(tree, framesModule, newLoopName, newLoopName) : type;
    const target = tree.expressions.add(new Reference(maker));
    const none = tree.expressions.run(new IdList<Expression>());
    const value = tree.expressions.add(new Invoke(target, none, false));
    const nothing = tree.types.run(new IdList<Type>());
    const form = tree.types.add(new Type(type, nothing));
    return new Variable(loop, form, value);
}

// program(), program(loop), or finish(program(loop), loop, "src/main.ts:1:1")
function run(tree: mut<Tree>, files: mut<RuntimeFiles>, entrance: Entrance, program: Id<Binding>, loop: Id<Binding> | null): Statement {
    const first = call(tree, program, loop, false);
    if (!entrance.waits || loop === null || !is<Evaluate>(first)) return first;
    let inputs = new IdList<Expression>();
    inputs.append(first.value);
    inputs.append(tree.expressions.add(new Reference(loop)));
    inputs.append(tree.expressions.add(new TextLiteral(entrance.place)));
    const finish = runtime(tree, files, runtimeFinish);
    const target = tree.expressions.add(new Reference(finish));
    const all = tree.expressions.run(inputs);
    return new Evaluate(tree.expressions.add(new Invoke(target, all, false)), true);
}

// The module that `mojo build` gets. It calls the program, and reports an error that nobody caught.
export function startModule(files: mut<RuntimeFiles>, entrance: Entrance): MojoFile {
    let tree = new Tree();
    const defined = link(tree, "std.sys.defines", "is_defined", "is_defined");
    // The entry can have any name, but `main` has to be the function of this module.
    const program = link(tree, entrance.main.module, entrance.main.symbol, "program");
    let statements = new IdList<Statement>();
    statements.append(tree.addStatement(new Requirement(defined, buildFlag, "Build with the command that `tsonic-mojo build` prints")));
    let loop: Id<Binding> | null = null;
    if (entrance.looped || entrance.waits) {
        loop = tree.bindings.add(new Binding("loop"));
        const made = makeLoop(tree, files, entrance.frames, loop);
        statements.append(tree.addStatement(made));
    }
    const guarded = entrance.main.fails || entrance.waits;
    const row = run(tree, files, entrance, program, loop);
    const first = tree.addStatement(row);
    let body = new IdList<Statement>();
    body.append(first);
    const end = loop === null ? null : runtime(tree, files, runtimeEndprogram);
    if (end !== null) {
        const statement = call(tree, end, loop, true);
        body.append(tree.addStatement(statement));
    }
    if (guarded) {
        const error = tree.bindings.add(new Binding("failure"));
        const block = tree.block(body);
        const caught = failed(tree, files, loop, end, error);
        statements.append(tree.addStatement(new Protect(block, new Handler(error, caught), null)));
    } else {
        for (let position: uint32 = 0; position < body.count(); position += 1) statements.append(body.at(position));
    }
    const main = tree.bindings.add(new Binding("main"));
    const parameters = tree.parameters.run(new IdList<Parameter>());
    const block = tree.block(statements);
    tree.items.add(new FunctionItem(main, new Routine(parameters, new Outcome(null, null), block, false)));
    return new MojoFile(startPath, printModule(tree));
}
