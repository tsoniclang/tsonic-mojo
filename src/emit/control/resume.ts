import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { mut, uint32 } from "@platform/core";
import { Binding } from "../../tree/binding.js";
import { intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorAnd, operatorEqual, operatorLess, operatorLessEqual } from "../../tree/operator.js";
import { Assign, If, type Statement, Variable } from "../../tree/statement.js";
import { binary, type ExpressionId, integer, reference, truth } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { headPart } from "./suspend.js";
import type { PointRange } from "../slots/point.js";

// The way back to a point: the step begins at the top and skips what is before its point.
export class Resume {
    private readonly binding: Id<Binding>;
    // Where the statements begin that belong together, for each open block of the output.
    private starts: Uint32Vector;

    // `used` says whether the body has points.
    constructor(frame: mut<Frame>, used: boolean) {
        this.binding = frame.link.tree.bindings.add(new Binding(used ? "resume" : null));
        this.starts = new Uint32Vector(0xffff_ffff);
    }

    // var resume = frame.base.head.state
    declare(frame: mut<Frame>, state: ExpressionId): void {
        const type = frame.link.plain(intrinsicUInt32);
        frame.statement(new Variable(this.binding, type, state));
    }

    enter(this: mut<Resume>, frame: Frame): void { this.starts.append(frame.written()); }
    leave(this: mut<Resume>): void { this.starts.pop(); }

    // The end of the statements before an operation with a point: they run only if the step does not go further. `declared` is a
    // variable that they fill.
    group(this: mut<Resume>, frame: mut<Frame>, declared: Statement | null): void {
        frame.flush();
        const start = this.starts.pop();
        const inside = frame.cut(start);
        if (declared !== null) frame.statement(declared);
        if (inside.count() !== 0) {
            const test = this.at(frame, 0);
            const block = frame.link.tree.block(inside);
            frame.statement(new If(test, block, null));
        }
        this.starts.append(frame.written());
    }

    // The end of an operation with points. If others follow, it is skipped on the way to them.
    behind(this: mut<Resume>, frame: mut<Frame>, last: uint32 | null): void {
        frame.flush();
        const start = this.starts.pop();
        if (last !== null) {
            const inside = frame.cut(start);
            const name = reference(frame.link.tree, this.binding);
            const end = integer(frame.link.tree, last);
            const test = binary(frame.link.tree, operatorLessEqual, name, end);
            const block = frame.link.tree.block(inside);
            frame.statement(new If(test, block, null));
        }
        this.starts.append(frame.written());
    }

    set(frame: mut<Frame>, number: uint32): Assign {
        const name = reference(frame.link.tree, this.binding);
        const value = integer(frame.link.tree, number);
        return new Assign(name, value);
    }

    // Only a jump to a loop surrounding the suspension ends the closing edge.
    arrive(frame: mut<Frame>, points: PointRange | null): void {
        if (points === null || !points.any()) return;
        const closing = headPart(frame, "closing");
        const inside = this.among(frame, points);
        const current = binary(frame.link.tree, operatorAnd, closing, inside);
        const no = truth(frame.link.tree, false);
        const reset = this.set(frame, 0);
        let end = new IdList<Statement>();
        end.append(frame.link.tree.addStatement(new Assign(closing, no)));
        end.append(frame.link.tree.addStatement(reset));
        const block = frame.link.tree.block(end);
        frame.statement(new If(current, block, null));
    }

    // resume == 2
    at(frame: mut<Frame>, number: uint32): ExpressionId {
        const name = reference(frame.link.tree, this.binding);
        const value = integer(frame.link.tree, number);
        return binary(frame.link.tree, operatorEqual, name, value);
    }

    // resume < 2
    before(frame: mut<Frame>, number: uint32): ExpressionId {
        const name = reference(frame.link.tree, this.binding);
        const value = integer(frame.link.tree, number);
        return binary(frame.link.tree, operatorLess, name, value);
    }

    // 2 <= resume and resume <= 3
    among(frame: mut<Frame>, range: PointRange): ExpressionId {
        if (range.first === range.last) return this.at(frame, range.first);
        const first = integer(frame.link.tree, range.first);
        const name = reference(frame.link.tree, this.binding);
        const least = binary(frame.link.tree, operatorLessEqual, first, name);
        const again = reference(frame.link.tree, this.binding);
        const last = integer(frame.link.tree, range.last);
        const most = binary(frame.link.tree, operatorLessEqual, again, last);
        return binary(frame.link.tree, operatorAnd, least, most);
    }
}
