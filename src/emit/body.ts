import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { Block } from "@core/block";
import { type Build, Join } from "@core/build";
import { Call } from "@core/call";
import type { Compute } from "@core/compute";
import { BreakExit, Choose, ContinueExit, Leave, Loop, ReturnExit, Scope } from "@core/control";
import { Inputs } from "@core/inputs";
import type { Operation, OperationId } from "@core/operation";
import type { Slot, SlotId } from "@core/slot";
import type { Transfer } from "@core/transfer";
import { kindNever } from "@types/domains";
import type { TypeId } from "@types/type-rows";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { Outline } from "@program/outline";
import { plainType } from "../layout/type.js";
import { runtimeFailure } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { Reference, Take } from "../tree/expression.js";
import { conventionChange, conventionOwn, conventionRead } from "../tree/type.js";
import { Outcome, Parameter, Routine } from "../tree/routine.js";
import { Assign, jumpBreak, jumpContinue, Raise, Return, type Statement, Variable } from "../tree/statement.js";
import { call } from "./call.js";
import { compute } from "./compute.js";
import { branch, choice, repeat } from "./control.js";
import { type ExpressionId, reference } from "./expression.js";
import { canFail } from "./failure.js";
import { type Frame, literal, Open, Result } from "./frame.js";
import { Levels } from "./level.js";
import { typedAs } from "./number.js";
import { give, operand, taken } from "./operand.js";
import type { Source } from "./source.js";
import { join } from "./text.js";
import { transfer } from "./transfer.js";
import { Variables } from "./variable.js";

// For each operation the slots that are declared before it, as a list through the slots.
class Declarations {
    // One more than a slot, or zero.
    private first: Uint32Vector;
    private next: Uint32Vector;

    constructor(source: Source, levels: Levels, variables: Variables) {
        const slots = source.code.body.rows.slots.count();
        this.first = zeros(source.code.body.rows.operations.count());
        this.next = zeros(slots);
        for (let position = slots; position > 0; position -= 1) {
            const slot = new Id<Slot>(position - 1);
            const spot = variables.at(slot);
            if (spot === null || variables.begins(slot) || !variables.declared(source, slot)) continue;
            const operation = levels.at(spot);
            this.next.replace(slot.position, this.first.at(operation.position));
            this.first.replace(operation.position, slot.position + 1);
        }
    }

    before(operation: OperationId): uint32 { return this.first.at(operation.position); }
    after(slot: uint32): uint32 { return this.next.at(slot); }
}

// A block that is complete: its statements, the value that a branch ends with, and how many expressions are inside each
// other in it.
class Part {
    statements: IdList<Statement>;
    readonly value: Open | null;
    readonly height: uint32;

    constructor(statements: owned<IdList<Statement>>, value: Open | null, height: uint32) {
        this.statements = move(statements);
        this.value = value;
        this.height = height;
    }
}

// Translates the operations of one body in their order.
class Writer {
    frame: mut<Frame, frame>;
    private readonly source: borrow<Source, source>;
    private readonly variables: Variables;
    private readonly declarations: Declarations;
    private inputs: Inputs;
    // The steps of the open loops, outermost first.
    private steps: List<Block>;

    constructor(frame: mut<Frame>, source: Source) {
        const outline = new Outline(source.code.body);
        const levels = new Levels(outline, source.code.body);
        const variables = new Variables(source, outline, levels);
        this.frame = frame;
        this.source = source;
        this.declarations = new Declarations(source, levels, variables);
        this.variables = move(variables);
        this.inputs = new Inputs();
        this.steps = createList<Block>();
    }

    parameters(this: mut<Writer>): IdList<Parameter> {
        let result = new IdList<Parameter>();
        const rows = this.source.code.body.inputs;
        for (let position: uint32 = 0; position < rows.count; position += 1) {
            const id = this.source.code.body.rows.pool.at(rows, position);
            const slot = this.source.slot(id);
            const binding = this.frame.link.tree.bindings.add(new Binding(this.source.wanted(id)));
            const type = this.frame.link.type(slot.type);
            this.frame.bind(id, binding);
            const other = slot.content.mutable() ? conventionChange : conventionRead;
            result.append(this.frame.link.tree.parameters.add(new Parameter(slot.content.owned() ? conventionOwn : other, binding, type)));
        }
        return move(result);
    }

    root(this: mut<Writer>): void {
        const block = this.source.code.body.root;
        this.block(block);
    }

    private block(this: mut<Writer>, block: Block): void {
        for (let position: uint32 = 0; position < block.count; position += 1) {
            // Nothing after an operation that does not end is reached, and only that would use the open expressions.
            if (position !== 0 && !this.ends(block, position - 1)) {
                while (this.frame.pending() !== 0) this.frame.pop();
                return;
            }
            const id = this.source.code.body.rows.operation(block, position);
            this.declare(id);
            this.operation(id);
        }
    }

    // Whether control goes on after the operation at this position of the block.
    private ends(block: Block, position: uint32): boolean {
        return this.source.completes(this.source.code.body.rows.operation(block, position));
    }

    private completes(block: Block): boolean { return block.count === 0 || this.ends(block, block.count - 1); }

    private declare(this: mut<Writer>, id: OperationId): void {
        for (let link = this.declarations.before(id); link !== 0; link = this.declarations.after(link - 1)) {
            const slot = new Id<Slot>(link - 1);
            const row = this.source.slot(slot);
            const binding = this.frame.link.tree.bindings.add(new Binding(this.source.wanted(slot)));
            const type = this.frame.link.type(row.type);
            this.frame.statement(new Variable(binding, type, null));
            this.frame.bind(slot, binding);
        }
    }

    // Takes the open expressions that the operation uses.
    private take(this: mut<Writer>, operation: Operation): void {
        const source: borrow<Source> = this.source;
        this.inputs.read(source.code.body.rows, operation);
        let count: uint32 = 0;
        for (let position: uint32 = 0; position < this.inputs.count(); position += 1) {
            if (source.nested(this.inputs.at(position).slot)) count += 1;
        }
        this.frame.take(count);
    }

    private operation(this: mut<Writer>, id: OperationId): void {
        const operation = this.source.code.body.rows.operations.at(id).operation;
        this.frame.current = id;
        this.take(operation);
        if (is<Transfer>(operation)) transfer(this.frame, this.source, this.variables, operation);
        else if (is<Compute>(operation)) compute(this.frame, this.source, this.variables, id, operation);
        else if (is<Call>(operation)) call(this.frame, this.source, this.variables, id, operation);
        else if (is<Build>(operation)) {
            if (!is<Join>(operation)) throw new Error("An object that is not written yet");
            const value = join(this.frame, this.source, operation);
            give(this.frame, this.source, this.variables, operation.result, new Result(value, false));
        } else if (is<Scope>(operation)) this.block(operation.body);
        else if (is<Choose>(operation)) this.choose(operation);
        else if (is<Loop>(operation)) this.loop(operation);
        else if (is<Leave>(operation)) this.leave(id, operation);
        else throw new Error("An operation that is not written yet");
    }

    private part(this: mut<Writer>, block: Block): Part {
        this.frame.enter();
        this.block(block);
        const value = this.frame.pending() === 0 ? null : this.frame.pop();
        const height = this.frame.height;
        const statements = this.frame.leave();
        return new Part(move(statements), value, height);
    }

    private choose(this: mut<Writer>, choose: Choose): void {
        const test = operand(this.frame, this.source, choose.test);
        const height = this.frame.height;
        const yes = this.part(choose.yes);
        const no = this.part(choose.no);
        const first = yes.value;
        const second = no.value;
        if (first === null && second === null) return branch(this.frame, test, yes.statements, no.statements);
        this.frame.height = height > yes.height ? height : yes.height;
        if (no.height > this.frame.height) this.frame.height = no.height;
        if (first !== null && second !== null) return this.join(test, move(yes), move(no));
        // One side leaves, so the other one goes on without a block.
        if (this.completes(choose.yes) && this.completes(choose.no)) throw new Error("Only one side of a branch has a value");
        const nothing = new IdList<Statement>();
        branch(this.frame, test, first === null ? yes.statements : nothing, first === null ? nothing : no.statements);
        this.goOn(first === null ? move(no) : move(yes));
    }

    private goOn(this: mut<Writer>, part: owned<Part>): void {
        for (let position: uint32 = 0; position < part.statements.count(); position += 1) this.frame.include(part.statements.at(position));
        const value = part.value;
        if (value !== null) this.frame.push(value);
    }

    // The value of a branch with statements gets a variable.
    private join(this: mut<Writer>, test: ExpressionId, yes: owned<Part>, no: owned<Part>): void {
        const first = yes.value;
        const second = no.value;
        if (first === null || second === null) throw new Error("A side of a branch has no value");
        if (yes.statements.count() === 0 && no.statements.count() === 0) {
            const both = literal(this.frame.link.tree, first.value) && literal(this.frame.link.tree, second.value);
            const left = both ? typedAs(this.frame.link, first.type, first.value) : first.value;
            const value = choice(this.frame.link.tree, test, left, second.value);
            return this.frame.push(new Open(value, first.type, false));
        }
        const binding = this.frame.link.tree.bindings.add(new Binding(null));
        this.frame.statement(new Variable(binding, first.type, null));
        yes.statements.append(this.store(binding, first.value));
        no.statements.append(this.store(binding, second.value));
        branch(this.frame, test, yes.statements, no.statements);
        const value = reference(this.frame.link.tree, binding);
        this.frame.push(new Open(value, first.type, true));
    }

    private store(this: mut<Writer>, binding: Id<Binding>, value: ExpressionId): Id<Statement> {
        const target = reference(this.frame.link.tree, binding);
        return this.frame.link.tree.addStatement(new Assign(target, value));
    }

    private loop(this: mut<Writer>, loop: Loop): void {
        appendRow(this.steps, loop.step);
        this.frame.enter();
        this.block(loop.body);
        if (this.completes(loop.body)) this.block(loop.step);
        const body = this.frame.leave();
        popRow(this.steps);
        repeat(this.frame, body);
    }

    private step(): Block { return rowAt(this.steps, rowCount(this.steps) - 1); }

    private leave(this: mut<Writer>, id: OperationId, leave: Leave): void {
        const exit = leave.exit;
        if (is<BreakExit>(exit)) return this.frame.statement(jumpBreak);
        if (is<ContinueExit>(exit)) {
            // Mojo goes on with the test, so the step comes first.
            const step = this.step();
            this.block(step);
            return this.frame.statement(jumpContinue);
        }
        if (is<ReturnExit>(exit)) return this.leaveBody(id, exit.value);
        const error = taken(this.frame, this.source, exit.error);
        const value = this.moved(error);
        this.frame.statement(new Raise(value));
    }

    private moved(this: mut<Writer>, value: ExpressionId): ExpressionId {
        return is<Reference>(this.frame.link.tree.expressions.at(value)) ? this.frame.link.tree.expressions.add(new Take(value)) : value;
    }

    private leaveBody(this: mut<Writer>, id: OperationId, result: SlotId | null): void {
        if (result === null) {
            // At the end of the function nothing has to be written.
            const root = this.source.code.body.root;
            const end = this.source.code.body.rows.operation(root, root.count - 1).same(id);
            if (!end) this.frame.statement(new Return(null));
            return;
        }
        if (this.variables.returned(result)) {
            const value = this.frame.pop();
            return this.frame.statement(new Return(value.value));
        }
        const kept = this.frame.variable(result);
        const value = plainType(this.source.program, this.source.slot(result).type) ? kept : this.moved(kept);
        this.frame.statement(new Return(value));
    }
}

// The function of the output for a body. `output` is the type of its result in the source.
export function writeBody(frame: mut<Frame>, source: Source, output: TypeId): Routine {
    const result = source.code.body.result;
    if (result !== null && !result.content.owned()) throw new Error("A returned loan is not written yet");
    let writer = new Writer(frame, source);
    const inputs = writer.parameters();
    writer.root();
    const body = writer.frame.finish();
    const parameters = writer.frame.link.tree.parameters.run(inputs);
    // Mojo has to know that nothing goes on after a call of a function that never returns.
    const never = source.program.types.kind(output).same(kindNever);
    const type = result !== null ? writer.frame.link.type(result.type) : never ? writer.frame.link.type(output) : null;
    const error = canFail(source.code) ? writer.frame.link.runtimeType(runtimeFailure) : null;
    return new Routine(parameters, new Outcome(type, error), body);
}
