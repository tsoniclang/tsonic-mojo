import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { type Uint32Vector, zeros } from "@base/uint32-vector";
import type { Block } from "@core/block";
import { Build, ClosureBuild, Complete } from "@core/build";
import { Call } from "@core/call";
import { Compute } from "@core/compute";
import { Advance, Await, BreakExit, Choose, ContinueExit, Leave, Loop, Protect, ReturnExit, Scope, Start, Yield } from "@core/control";
import { type EdgeWay, wayNo, wayYes } from "@core/edge";
import { Inputs } from "@core/inputs";
import type { InstanceId } from "@core/key";
import { type LoopId, rootScope, type ScopeId } from "@core/marks";
import type { Operation, OperationId } from "@core/operation";
import { Parts } from "@core/parts";
import type { Slot, SlotId } from "@core/slot";
import { Transfer, Write } from "@core/transfer";
import type { Verified } from "@core/verified";
import { type borrow, Error, is, move, type mut, type origins, type uint32 } from "@platform/core";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/program";
import { kindNever } from "@types/domains";
import { ownedPassing, type TypeId } from "@types/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { runtimeFailure, runtimeUnreached } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { receiver } from "../tree/expression.js";
import { Parameter, Routine } from "../tree/routine.js";
import { Evaluate, Handler, If, jumpBreak, jumpContinue, Protect as Guarded, Raise, Return, type Statement,
    Variable } from "../tree/statement.js";
import { Outcome, type Type } from "../tree/type.js";
import { build, complete, fieldValue } from "./build.js";
import { call } from "./call.js";
import { closure } from "./closure.js";
import { compute } from "./compute.js";
import { repeat } from "./control.js";
import { invoke0, method1, reference, typeValue } from "./expression.js";
import { canFail, fails } from "./fault.js";
import { Frame, heldValue, holding } from "./frame.js";
import { Jumps } from "./jump.js";
import type { Levels } from "./level.js";
import type { Link } from "./link.js";
import { declare, heldAs, onward, operand, taken, whole } from "./operand.js";
import { ended, merge, type Part } from "./part.js";
import { takeApart } from "./parts.js";
import { Plan } from "./plan.js";
import { Scopes } from "./scope.js";
import { Source } from "./source.js";
import { suspend } from "./suspend.js";
import { replace, transfer } from "./transfer.js";
import { contentType, inputForm, loopInput, spaceType } from "./typing.js";
import type { Variables } from "./variable.js";

// The variables that are declared before an operation without a value.
class Declarations {
    // One more than a slot, or zero.
    private first: Uint32Vector;
    private next: Uint32Vector;

    constructor(source: Source, plan: Plan) {
        const slots = source.code.body.rows.slots.count();
        this.first = zeros(source.code.body.rows.operations.count());
        this.next = zeros(slots);
        const levels: borrow<Levels> = plan.levels;
        for (let position = slots; position > 0; position -= 1) {
            const slot = new Id<Slot>(position - 1);
            const spot = plan.variables.at(slot);
            if (spot === null || !plan.variables.declared(source, slot)) continue;
            if (plan.variables.begins(slot) && !plan.spaces.has(slot)) continue;
            const operation = levels.at(spot);
            this.next.replace(slot.position, this.first.at(operation.position));
            this.first.replace(operation.position, slot.position + 1);
        }
    }

    before(operation: OperationId): uint32 { return this.first.at(operation.position); }
    after(slot: uint32): uint32 { return this.next.at(slot); }
}

// Mojo reads the names of its conventions as such in front of an input, also in backticks.
function inputName(wanted: string | null): string | null {
    if (wanted === null) return null;
    const taken = wanted === "read" || wanted === "imm" || wanted === "mut" || wanted === "out" || wanted === "deinit";
    return taken ? concat(wanted, "_") : wanted;
}

// Translates the operations of one body in their order.
class Writer {
    frame: mut<Frame, frame>;
    private readonly source: borrow<Source, source>;
    private readonly plan: borrow<Plan, plan>;
    private readonly declarations: Declarations;
    private scopes: origins<Scopes, source | plan>;
    private inputs: Inputs;
    // The open loops, outermost first.
    private loops: List<Loop>;
    private jumps: Jumps;
    // How many finalizers are around the operation.
    private finalizers: uint32;

    constructor(frame: mut<Frame>, source: Source, plan: Plan) {
        this.frame = frame;
        this.source = source;
        this.plan = plan;
        this.declarations = new Declarations(source, plan);
        this.scopes = new Scopes(source, plan);
        this.inputs = new Inputs();
        this.loops = createList<Loop>();
        this.jumps = new Jumps();
        this.finalizers = 0;
    }

    parameters(this: mut<Writer>, looped: boolean, extra: IdList<Parameter>): IdList<Parameter> {
        let result = new IdList<Parameter>();
        for (let position: uint32 = 0; position < extra.count(); position += 1) result.append(extra.at(position));
        if (looped) {
            const binding = this.frame.link.tree.bindings.add(new Binding("loop"));
            const form = loopInput(this.frame.link);
            result.append(this.frame.link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
            this.frame.loop = reference(this.frame.link.tree, binding);
        }
        const rows = this.source.code.body.inputs;
        for (let position: uint32 = 0; position < rows.count; position += 1) {
            const id = this.source.code.body.rows.pool.at(rows, position);
            const slot = this.source.slot(id);
            const binding = this.frame.link.tree.bindings.add(new Binding(inputName(this.source.wanted(id))));
            const form = inputForm(this.frame.link, slot.type, slot.content);
            this.frame.bind(id, binding, heldValue);
            result.append(this.frame.link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
        }
        return move(result);
    }

    root(this: mut<Writer>): void {
        this.scopes.flags.name(this.frame);
        this.housed();
        const block = this.source.code.body.root;
        this.scope(rootScope(), block);
        this.scopes.close(this.frame);
    }

    private block(this: mut<Writer>, block: Block): void {
        for (let position: uint32 = 0; position < block.count; position += 1) {
            if (this.frame.link.refused()) return;
            // Nothing after an operation that does not end is reached, and only that would use the open expressions.
            if (position !== 0 && !this.ends(block, position - 1)) {
                while (this.frame.pending() !== 0) this.frame.pop();
                return;
            }
            const id = this.source.code.body.rows.operation(block, position);
            if (this.source.spared(id)) continue;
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
            if (this.plan.spaces.has(slot)) this.space(slot);
            else declare(this.frame, this.source, slot, null);
        }
    }

    // An input that is there only on some ways, or of which parts are moved out, goes into a `Space`.
    private housed(this: mut<Writer>): void {
        const rows = this.source.code.body.inputs;
        for (let position: uint32 = 0; position < rows.count; position += 1) {
            const slot = this.source.code.body.rows.pool.at(rows, position);
            if (!this.plan.spaces.has(slot)) continue;
            const given = whole(this.frame, this.source, slot);
            this.space(slot);
            const space = this.frame.space(slot);
            if (space === null) throw new Error("A slot without its space");
            const filled = method1(this.frame.link.tree, space, "fill", given);
            this.frame.statement(new Evaluate(filled, true));
        }
    }

    private space(this: mut<Writer>, slot: SlotId): void {
        const row = this.source.slot(slot);
        const inside = contentType(this.frame.link, row.type, row.content);
        const type = spaceType(this.frame.link, inside);
        const binding = this.frame.link.tree.bindings.add(new Binding(this.source.wanted(slot)));
        const callee = typeValue(this.frame.link.tree, type);
        const empty = invoke0(this.frame.link.tree, callee);
        this.frame.statement(new Variable(binding, type, empty));
        this.frame.bindSpace(slot, binding);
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
        const row = this.source.code.body.rows.operations.at(id);
        const operation = row.operation;
        this.frame.current = id;
        this.frame.link.origin = row.origin;
        if (is<Scope>(operation)) return this.scope(operation.mark, operation.body);
        if (is<Choose>(operation) || is<Loop>(operation) || is<Protect>(operation)) {
            this.scopes.close(this.frame);
            this.take(operation);
            this.structured(id, operation);
            this.scopes.flags.completed(this.frame, id);
            return;
        }
        if (is<Leave>(operation)) {
            this.scopes.leaving(this.frame, id);
            this.take(operation);
            return this.leave(id, operation);
        }
        this.scopes.before(this.frame, id);
        const fields = this.plan.literals.fields(id);
        if (fields === null) this.take(operation);
        else this.frame.take(fields);
        // Mojo 1.3.0 ends with a segmentation fault there.
        if (this.finalizers !== 0 && is<Call>(operation) && !this.source.completes(id)) this.frame.link.refuse("a call in a finalizer that never returns");
        if (this.frame.link.refused()) return;
        this.simple(id, operation);
        this.scopes.flags.completed(this.frame, id);
    }

    private structured(this: mut<Writer>, id: OperationId, operation: Choose | Loop | Protect): void {
        if (is<Choose>(operation)) this.choose(id, operation);
        else if (is<Loop>(operation)) this.loop(operation);
        else this.protect(operation);
    }

    private simple(this: mut<Writer>, id: OperationId, operation: Operation): void {
        const source: borrow<Source> = this.source;
        const variables: borrow<Variables> = this.plan.variables;
        if (this.plan.literals.has(id)) this.literal(operation);
        else if (is<Write>(operation) && this.plan.releases.of(source.code.facts.operations.at(id).previous) !== 0) {
            const released = this.scopes.previous(this.frame, id);
            replace(this.frame, source, operation, released, this.plan.exits.replacedThrows(id));
        } else if (is<Transfer>(operation)) transfer(this.frame, source, variables, operation);
        else if (is<Compute>(operation)) compute(this.frame, source, variables, id, operation);
        else if (is<Call>(operation)) call(this.frame, source, variables, id, operation);
        else if (is<ClosureBuild>(operation)) closure(this.frame, source, variables, operation);
        else if (is<Build>(operation)) build(this.frame, source, variables, operation);
        else if (is<Parts>(operation)) takeApart(this.frame, source, variables, id, operation);
        else if (is<Start | Await | Yield | Advance>(operation)) suspend(this.frame, source, variables, id, operation);
        else throw new Error("Expected an operation without blocks");
    }

    // One of the operations that make an object with all fields at once.
    private literal(this: mut<Writer>, operation: Operation): void {
        const source: borrow<Source> = this.source;
        const variables: borrow<Variables> = this.plan.variables;
        if (is<Write>(operation)) return fieldValue(this.frame, source, operation);
        if (is<Complete>(operation)) complete(this.frame, source, variables, this.plan.literals, operation);
    }

    private scope(this: mut<Writer>, scope: ScopeId, block: Block): void {
        this.scopes.flags.declare(this.frame, this.source, scope);
        this.block(block);
        if (block.count === 0 || this.frame.link.refused()) return;
        this.scopes.end(this.frame, scope, this.source.code.body.rows.operation(block, block.count - 1));
    }

    private part(this: mut<Writer>, id: OperationId, way: EdgeWay, block: Block): Part {
        this.frame.enter();
        this.scopes.flags.on(this.frame, id, way);
        this.block(block);
        // Such a way cannot be taken, and Mojo does not see that.
        if (this.completes(block) && !this.source.completes(id)) this.unreached();
        this.scopes.close(this.frame);
        return ended(this.frame);
    }

    private unreached(this: mut<Writer>): void {
        const binding = this.frame.link.runtime(runtimeUnreached);
        const callee = reference(this.frame.link.tree, binding);
        const call = invoke0(this.frame.link.tree, callee);
        this.frame.statement(new Evaluate(call, true));
    }

    private choose(this: mut<Writer>, id: OperationId, choose: Choose): void {
        const test = operand(this.frame, this.source, choose.test);
        const height = this.frame.height;
        const yes = this.part(id, wayYes, choose.yes);
        const no = this.part(id, wayNo, choose.no);
        if (this.frame.link.refused()) return;
        merge(this.frame, test, height, move(yes), move(no));
    }

    private statements(this: mut<Writer>, block: Block): IdList<Statement> {
        this.frame.enter();
        this.block(block);
        this.scopes.close(this.frame);
        return this.frame.leave();
    }

    private loop(this: mut<Writer>, loop: Loop): void {
        appendRow(this.loops, loop);
        this.frame.enter();
        this.block(loop.body);
        if (this.completes(loop.body)) this.block(loop.step);
        this.scopes.close(this.frame);
        const body = this.frame.leave();
        popRow(this.loops);
        if (this.frame.link.refused()) return;
        const whole = this.jumps.declared(this.frame, loop.mark, body);
        repeat(this.frame, whole);
        this.further();
    }

    // Behind a loop: the jumps that go further out.
    private further(this: mut<Writer>): void {
        for (let position: uint32 = 0; position < this.jumps.count(); position += 1) {
            const jump = this.jumps.passing(position);
            if (jump === null) continue;
            const step = rowAt(this.loops, rowCount(this.loops) - 1).step;
            const arrives = this.innermost(jump.loop);
            if (arrives) this.jumps.arrive(position);
            let rest = arrives && jump.again ? this.statements(step) : new IdList<Statement>();
            rest.append(this.frame.link.tree.addStatement(arrives && jump.again ? jumpContinue : jumpBreak));
            const test = reference(this.frame.link.tree, jump.flag);
            const yes = this.frame.link.tree.block(rest);
            this.frame.statement(new If(test, yes, null));
        }
    }

    private protect(this: mut<Writer>, protect: Protect): void {
        const inside = this.statements(protect.body);
        const body = this.frame.link.tree.block(inside);
        // Mojo refuses a handler that nothing reaches.
        const handler = fails(this.source.code, protect.body) ? protect.handler : null;
        const finalizer = protect.finalizer;
        if (handler === null && finalizer === null) {
            for (let position: uint32 = 0; position < inside.count(); position += 1) this.frame.include(inside.at(position));
            return;
        }
        let caught: Handler | null = null;
        if (handler !== null) {
            const binding = this.frame.link.tree.bindings.add(new Binding(this.source.wanted(handler.error)));
            this.frame.bind(handler.error, binding, heldValue);
            const handled = this.statements(handler.body);
            caught = new Handler(binding, this.frame.link.tree.block(handled));
        }
        if (finalizer === null) return this.frame.statement(new Guarded(body, caught, null));
        this.finalizers += 1;
        const last = this.statements(finalizer.body);
        this.finalizers -= 1;
        // A finalizer that leaves replaces an error too, but Mojo wants to see where the error ends.
        if (handler === null && !this.completes(finalizer.body) && fails(this.source.code, protect.body)) {
            const nothing = this.frame.link.tree.bindings.add(new Binding("failure"));
            const none = new IdList<Statement>();
            caught = new Handler(nothing, this.frame.link.tree.block(none));
        }
        const end = this.frame.link.tree.block(last);
        this.frame.statement(new Guarded(body, caught, end));
    }

    private leave(this: mut<Writer>, id: OperationId, leave: Leave): void {
        const exit = leave.exit;
        if (is<ReturnExit>(exit)) return this.leaveBody(id, exit.value);
        if (is<BreakExit>(exit)) {
            if (!this.innermost(exit.loop)) return this.jumps.start(this.frame, exit.loop, false);
            return this.frame.statement(jumpBreak);
        }
        if (is<ContinueExit>(exit)) {
            if (!this.innermost(exit.loop)) return this.jumps.start(this.frame, exit.loop, true);
            // Mojo goes on with the test, so the step comes first.
            const step = rowAt(this.loops, rowCount(this.loops) - 1).step;
            this.block(step);
            return this.frame.statement(jumpContinue);
        }
        const error = taken(this.frame, this.source, exit.error);
        this.frame.statement(new Raise(error));
    }

    private innermost(loop: LoopId): boolean { return rowAt(this.loops, rowCount(this.loops) - 1).mark.same(loop); }

    private leaveBody(this: mut<Writer>, id: OperationId, result: SlotId | null): void {
        if (result === null || this.source.object !== null) {
            // At the end of the function nothing has to be written.
            const root = this.source.code.body.root;
            const end = this.source.code.body.rows.operation(root, root.count - 1).same(id);
            if (!end) this.frame.statement(new Return(null));
            return;
        }
        const row = this.source.slot(result);
        const output = this.source.code.body.result;
        if (output === null || !output.type.same(row.type)) {
            this.frame.link.refuse("a result of another type that a finalizer replaces");
            return;
        }
        const held = heldAs(this.frame.link, row.type, row.content);
        if (this.plan.variables.returned(result)) {
            const last = this.frame.pop();
            const whole = row.content.owned() ? onward(this.frame.link, row.type, last.value) : last.value;
            const given = holding(this.frame.link, whole, held);
            return this.frame.statement(new Return(given));
        }
        const kept = whole(this.frame, this.source, result);
        const value = holding(this.frame.link, kept, held);
        this.frame.statement(new Return(value));
    }
}

// The type of the result, or null if there is none. `output` is the one in the source.
function given(frame: mut<Frame>, source: Source, output: TypeId): Id<Type> | null {
    const result = source.code.body.result;
    if (result !== null) return contentType(frame.link, result.type, result.content);
    // Mojo has to know that nothing goes on after a call of a function that never returns.
    return source.program.types.kind(output).same(kindNever) ? contentType(frame.link, output, ownedPassing) : null;
}

// The function of the output for a function of the program. `extra` are the inputs that the source does not have.
export function instanceBody(link: mut<Link>, program: Program, layout: Layout, id: InstanceId, extra: IdList<Parameter>): Routine {
    const code: borrow<Verified> = program.rows.instances.at(id).code;
    const source = new Source(program, layout, code, layout.bodies.instance(id));
    const result = program.rows.instances.at(id).signature.result;
    let frame = new Frame(link, code.body.rows.slots.count());
    const plan = new Plan(source);
    return writeBody(frame, source, plan, result, extra);
}

// The function of the output for a body. `output` is the type of its result in the source.
export function writeBody(frame: mut<Frame>, source: Source, plan: Plan, output: TypeId, extra: IdList<Parameter>): Routine {
    let writer = new Writer(frame, source, plan);
    const inputs = writer.parameters(source.looped, extra);
    const result = source.code.body.result;
    const object = source.object;
    if (object !== null) {
        const self = writer.frame.link.tree.expressions.add(receiver);
        writer.frame.settle(object, self);
    }
    writer.root();
    const type = result === null || object === null ? given(writer.frame, source, output) : null;
    const body = writer.frame.finish();
    const parameters = writer.frame.link.tree.parameters.run(inputs);
    const error = canFail(source.code) ? writer.frame.link.runtimeType(runtimeFailure) : null;
    return new Routine(parameters, new Outcome(type, error), body);
}
