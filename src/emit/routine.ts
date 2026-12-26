import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import type { Verified } from "@core/bodies/verified";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindNever } from "@types/domains/domains";
import { ownedPassing, type TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { runtimeFailure } from "../runtime/catalog.js";
import { receiver } from "../tree/expression.js";
import { Routine } from "../tree/routine.js";
import { type Parameter, Outcome, type Type } from "../tree/type.js";
import { Writer } from "./body.js";
import { Frame, heldValue } from "./frame/frame.js";
import { Incoming, inputSlot } from "./slots/incoming.js";
import type { Link } from "./frame/link.js";
import { Plan } from "./slots/plan.js";
import { Source } from "./frame/source.js";
import { contentType } from "./types/typing.js";

// The type of the result, or null if there is none. `output` is the one in the source.
function given(frame: mut<Frame>, source: Source, output: TypeId): Id<Type> | null {
    const result = source.code.body.result;
    if (result !== null) return contentType(frame.link, result.type, result.content);
    // Mojo has to know that nothing goes on after a call of a function that never returns.
    return source.program.types.kind(output).same(kindNever) ? contentType(frame.link, output, ownedPassing) : null;
}

// The statements of a body. Its inputs have their names already.
export function writeStatements(frame: mut<Frame>, source: Source, plan: Plan): void {
    let writer = new Writer(frame, source, plan);
    const object = source.object;
    if (object !== null && writer.frame.link.gpu.device === null && !plan.homes.stored(object)) {
        const self = writer.frame.link.tree.expressions.add(receiver);
        writer.frame.settle(object, self);
    }
    writer.root();
}

// The function of the output for a function of the program. `extra` are the inputs that the source does not have.
export function instanceBody(link: mut<Link>, program: Program, layout: Layout, id: InstanceId, extra: IdList<Parameter>): Routine {
    const code: borrow<Verified> = program.rows.instances.at(id).code;
    let source = new Source(program, layout, code, layout.bodies.instance(id));
    const result = program.rows.instances.at(id).signature.result;
    let frame = new Frame(link, code.body.rows.slots.count());
    return writeBody(frame, source, result, extra);
}

// The function of the output for a body that does not wait. `output` is the type of its result in the source.
export function writeBody(frame: mut<Frame>, source: mut<Source>, output: TypeId, extra: IdList<Parameter>): Routine {
    const plan = new Plan(source);
    const incoming = new Incoming(frame.link, source, extra);
    frame.loop = incoming.loop;
    for (let position: uint32 = 0; position < incoming.bindings.count(); position += 1) {
        frame.bind(inputSlot(source, position), incoming.bindings.at(position), heldValue);
    }
    writeStatements(frame, source, plan);
    const body = frame.finish();
    const object = source.object;
    const type = object === null ? given(frame, source, output)
        : frame.link.gpu.device === null ? null : contentType(frame.link, source.slot(object).type, ownedPassing);
    const parameters = frame.link.tree.parameters.run(incoming.parameters);
    const error = frame.link.gpu.device === null && source.layout.raising.body(source.body) ? frame.link.runtimeType(runtimeFailure) : null;
    return new Routine(parameters, new Outcome(type, error), body, false);
}
