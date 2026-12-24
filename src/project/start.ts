import type { Id } from "@base/id";
import { IdList } from "@base/id-list";
import type { mut } from "@platform/core";
import { printModule } from "../printer/module.js";
import { type RuntimeName, runtimeReport } from "../runtime/catalog.js";
import { type RuntimeFiles, runtimeModule } from "../runtime/files.js";
import { Binding } from "../tree/binding.js";
import type { Block } from "../tree/block.js";
import { Invoke, Reference, type Expression } from "../tree/expression.js";
import { FunctionItem, Import } from "../tree/item.js";
import { type Parameter, Routine } from "../tree/routine.js";
import { Outcome } from "../tree/type.js";
import { Evaluate, Handler, Protect, Requirement, type Statement } from "../tree/statement.js";
import { Tree } from "../tree/tree.js";
import { MojoFile } from "./files.js";
import { buildFlag } from "./options.js";

const startPath = "start.mojo";

function single(tree: mut<Tree>, statement: Statement): Block {
    let statements = new IdList<Statement>();
    statements.append(tree.addStatement(statement));
    return tree.block(statements);
}

function call(tree: mut<Tree>, callee: Id<Binding>, input: Id<Binding> | null): Statement {
    const target = tree.expressions.add(new Reference(callee));
    let inputs = new IdList<Expression>();
    if (input !== null) inputs.append(tree.expressions.add(new Reference(input)));
    const run = tree.expressions.run(inputs);
    return new Evaluate(tree.expressions.add(new Invoke(target, run)), true);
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

// The module that `mojo build` gets. It calls the program, and reports an error that nobody caught.
export function startModule(files: mut<RuntimeFiles>, module: string, name: string, fails: boolean): MojoFile {
    let tree = new Tree();
    const defined = link(tree, "std.sys.defines", "is_defined", "is_defined");
    // The entry can have any name, but `main` has to be the function of this module.
    const program = link(tree, module, name, "program");
    let row = call(tree, program, null);
    if (fails) {
        const report = runtime(tree, files, runtimeReport);
        const error = tree.bindings.add(new Binding("failure"));
        const body = single(tree, row);
        const handler = call(tree, report, error);
        row = new Protect(body, new Handler(error, single(tree, handler)), null);
    }
    const main = tree.bindings.add(new Binding("main"));
    const parameters = tree.parameters.run(new IdList<Parameter>());
    let statements = new IdList<Statement>();
    statements.append(tree.addStatement(new Requirement(defined, buildFlag, "Build with the options that `tsonic-mojo options` prints")));
    statements.append(tree.addStatement(row));
    const block = tree.block(statements);
    tree.items.add(new FunctionItem(main, new Routine(parameters, new Outcome(null, null), block)));
    return new MojoFile(startPath, printModule(tree));
}
