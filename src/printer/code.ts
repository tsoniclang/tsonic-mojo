import { Id } from "@base/id";
import { IdList } from "@base/id-list";
import { Uint32Vector } from "@base/uint32-vector";
import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Binding } from "../tree/binding.js";
import type { Block } from "../tree/block.js";
import { Binary, Choice, Invoke, Reference, Specialize, Take, Unary, type Expression } from "../tree/expression.js";
import type { Intrinsic, NumberName } from "../tree/intrinsic.js";
import type { StructItem } from "../tree/item.js";
import { FloatLiteral, IntegerLiteral, TextLiteral, TruthLiteral } from "../tree/literal.js";
import { accessStrength, choiceStrength, orStrength, primaryStrength } from "../tree/precedence.js";
import type { Parameter, Routine } from "../tree/routine.js";
import type { Run } from "../tree/run.js";
import { Assign, Evaluate, If, Protect, Raise, Requirement, Return, Variable, While, type Statement } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Type } from "../tree/type.js";
import { Names } from "./names.js";
import { floatText, integerText } from "./numbers.js";
import { leftStrength, rightStrength, strength } from "./strength.js";
import { identifier, quote } from "./words.js";
import { Writer } from "./writer.js";

// Expressions, statements and functions contain each other, so one class prints them.
export class Code {
    private readonly tree: borrow<Tree>;
    names: Names;
    out: Writer;
    // The unfinished left operands of all open expressions, outermost first.
    private spine: IdList<Expression>;
    private wrapped: Uint32Vector;

    constructor(tree: Tree) {
        this.tree = tree;
        this.names = new Names(tree.bindings);
        this.out = new Writer();
        this.spine = new IdList<Expression>();
        this.wrapped = new Uint32Vector(0xffff_ffff);
    }

    declare(this: mut<Code>, binding: Id<Binding>): void { this.names.give(binding, this.tree.bindings); }
    name(this: mut<Code>, binding: Id<Binding>): void { identifier(this.out, this.names.of(binding)); }

    type(this: mut<Code>, id: Id<Type>): void {
        const row = this.tree.types.at(id);
        const name = row.name;
        if (is<Id<Binding>>(name)) this.name(name);
        else if (is<NumberName>(name)) this.kind(name);
        else this.intrinsic(name);
        if (row.inputs.count !== 0) this.types(row.inputs);
    }

    private types(this: mut<Code>, inputs: Run<Type>): void {
        this.out.text("[");
        for (let position: uint32 = 0; position < inputs.count; position += 1) {
            if (position !== 0) this.out.text(", ");
            const input = this.tree.types.item(inputs, position);
            this.type(input);
        }
        this.out.text("]");
    }

    private intrinsic(this: mut<Code>, row: Intrinsic): void {
        this.out.text(this.names.intrinsic(row.name));
    }

    private kind(this: mut<Code>, row: NumberName): void {
        this.out.text(this.names.intrinsic("DType"));
        this.out.text(".");
        this.out.text(row.name);
    }

    // The operand that begins the text of an expression.
    private first(row: Expression): Id<Expression> | null {
        if (is<Binary>(row)) return row.left;
        if (is<Invoke>(row)) return row.callee;
        if (is<Take>(row)) return row.place;
        return is<Choice>(row) ? row.yes : null;
    }

    private firstStrength(row: Expression): uint32 {
        if (is<Binary>(row)) return leftStrength(row);
        return is<Choice>(row) ? orStrength : accessStrength;
    }

    // Left operands are followed by a loop, so a long chain needs no stack.
    expression(this: mut<Code>, id: Id<Expression>, least: uint32): void {
        const mark = this.spine.count();
        let current = id;
        let needed = least;
        while (true) {
            const row = this.tree.expressions.at(current);
            const wrap = strength(row) < needed;
            if (wrap) this.out.text("(");
            const next = this.first(row);
            if (next === null) {
                this.leaf(row);
                if (wrap) this.out.text(")");
                break;
            }
            this.spine.append(current);
            this.wrapped.append(wrap ? 1 : 0);
            needed = this.firstStrength(row);
            current = next;
        }
        while (this.spine.count() !== mark) {
            const row = this.tree.expressions.at(this.spine.pop());
            this.rest(row);
            if (this.wrapped.pop() !== 0) this.out.text(")");
        }
    }

    private rest(this: mut<Code>, row: Expression): void {
        if (is<Binary>(row)) {
            this.out.text(" ");
            this.out.text(row.operator.text);
            this.out.text(" ");
            return this.expression(row.right, rightStrength(row));
        }
        if (is<Invoke>(row)) {
            this.out.text("(");
            this.list(row.inputs);
            return this.out.text(")");
        }
        if (is<Take>(row)) return this.out.text("^");
        if (is<Choice>(row)) {
            this.out.text(" if ");
            this.expression(row.test, orStrength);
            this.out.text(" else ");
            this.expression(row.no, choiceStrength);
        }
    }

    private list(this: mut<Code>, items: Run<Expression>): void {
        for (let position: uint32 = 0; position < items.count; position += 1) {
            if (position !== 0) this.out.text(", ");
            const item = this.tree.expressions.item(items, position);
            this.expression(item, choiceStrength);
        }
    }

    private leaf(this: mut<Code>, row: Expression): void {
        if (is<Reference>(row)) return this.name(row.binding);
        if (is<Intrinsic>(row)) return this.intrinsic(row);
        if (is<IntegerLiteral>(row)) return this.out.text(integerText(row));
        if (is<TextLiteral>(row)) return quote(this.out, row.value);
        if (is<TruthLiteral>(row)) return this.out.text(row.value ? "True" : "False");
        if (is<FloatLiteral>(row)) return this.out.text(floatText(row));
        if (is<Unary>(row)) return this.unary(row);
        if (is<Specialize>(row)) {
            this.name(row.callee);
            this.types(row.inputs);
        }
    }

    private unary(this: mut<Code>, row: Unary): void {
        this.out.text(row.operator.text);
        this.expression(row.operand, row.operator.strength);
    }

    private parameter(this: mut<Code>, row: Parameter): void {
        this.out.text(row.convention.text);
        this.declare(row.binding);
        this.name(row.binding);
        this.out.text(": ");
        this.type(row.type);
    }

    // Everything of a function after its name.
    routine(this: mut<Code>, routine: Routine): void {
        const mark = this.names.enter();
        this.out.text("(");
        for (let position: uint32 = 0; position < routine.parameters.count; position += 1) {
            if (position !== 0) this.out.text(", ");
            const row = this.tree.parameters.at(this.tree.parameters.item(routine.parameters, position));
            this.parameter(row);
        }
        this.out.text(")");
        const error = routine.outcome.error;
        if (error !== null) {
            this.out.text(" raises ");
            this.type(error);
        }
        const value = routine.outcome.value;
        if (value !== null) {
            this.out.text(" -> ");
            this.type(value);
        }
        this.out.text(":");
        this.block(routine.body);
        this.names.leave(mark);
    }

    // The ordinary declaration of a class, with its fields in order.
    structure(this: mut<Code>, item: StructItem): void {
        if (item.fields.count === 0) throw new Error("A class without fields has no ordinary declaration");
        this.out.text("@");
        this.out.text("fieldwise_init");
        this.out.line();
        this.out.text("struct ");
        this.name(item.binding);
        this.out.text("(");
        this.out.text(this.names.intrinsic("Movable"));
        this.out.text("):");
        this.out.depth += 1;
        for (let position: uint32 = 0; position < item.fields.count; position += 1) {
            this.out.line();
            const field = this.tree.fields.at(this.tree.fields.item(item.fields, position));
            this.out.text("var ");
            identifier(this.out, field.name);
            this.out.text(": ");
            this.type(field.type);
        }
        this.out.depth -= 1;
    }

    // The statements below a line that ends with a colon.
    private block(this: mut<Code>, block: Block): void {
        this.out.depth += 1;
        const mark = this.names.enter();
        for (let position: uint32 = 0; position < block.count; position += 1) {
            const row = this.tree.statement(block, position);
            if (is<Variable>(row)) this.declare(row.binding);
        }
        if (block.count === 0) {
            this.out.line();
            this.out.text("pass");
        }
        for (let position: uint32 = 0; position < block.count; position += 1) {
            this.out.line();
            const row = this.tree.statement(block, position);
            this.statement(row);
        }
        this.names.leave(mark);
        this.out.depth -= 1;
    }

    private statement(this: mut<Code>, row: Statement): void {
        if (is<Evaluate>(row)) {
            if (!row.used) this.out.text("_ = ");
            return this.expression(row.value, choiceStrength);
        }
        if (is<Variable>(row)) return this.variable(row);
        if (is<Assign>(row)) return this.assign(row);
        if (is<If>(row)) return this.branch(row);
        if (is<While>(row)) return this.repeat(row);
        if (is<Return>(row)) return this.simple("return", row.value);
        if (is<Raise>(row)) return this.simple("raise", row.value);
        if (is<Protect>(row)) return this.protect(row);
        if (is<Requirement>(row)) return this.requirement(row);
        this.out.text(row.text);
    }

    private variable(this: mut<Code>, row: Variable): void {
        this.out.text("var ");
        this.name(row.binding);
        this.out.text(": ");
        this.type(row.type);
        const value = row.value;
        if (value === null) return;
        this.out.text(" = ");
        this.expression(value, choiceStrength);
    }

    // The value of `x = x + value`, or null.
    private update(row: Assign): Binary | null {
        const target = this.tree.expressions.at(row.target);
        const value = this.tree.expressions.at(row.value);
        if (!is<Reference>(target) || !is<Binary>(value) || !value.operator.updates) return null;
        const left = this.tree.expressions.at(value.left);
        return is<Reference>(left) && left.binding.same(target.binding) ? value : null;
    }

    private assign(this: mut<Code>, row: Assign): void {
        this.expression(row.target, primaryStrength);
        const update = this.update(row);
        this.out.text(" ");
        if (update !== null) this.out.text(update.operator.text);
        this.out.text("= ");
        this.expression(update === null ? row.value : update.right, choiceStrength);
    }

    private simple(this: mut<Code>, word: string, value: Id<Expression> | null): void {
        this.out.text(word);
        if (value === null) return;
        this.out.text(" ");
        this.expression(value, choiceStrength);
    }

    // An else that holds only another if continues the chain.
    private branch(this: mut<Code>, first: If): void {
        let row = first;
        this.out.text("if ");
        while (true) {
            this.expression(row.test, choiceStrength);
            this.out.text(":");
            this.block(row.yes);
            const no = row.no;
            if (no === null) return;
            this.out.line();
            const only = no.count === 1 ? this.tree.statement(no, 0) : null;
            if (only === null || !is<If>(only)) {
                this.out.text("else:");
                return this.block(no);
            }
            this.out.text("elif ");
            row = only;
        }
    }

    private protect(this: mut<Code>, row: Protect): void {
        this.out.text("try:");
        this.block(row.body);
        this.out.line();
        this.out.text("except ");
        const mark = this.names.enter();
        this.declare(row.error);
        this.name(row.error);
        this.out.text(":");
        this.block(row.handler);
        this.names.leave(mark);
    }

    private requirement(this: mut<Code>, row: Requirement): void {
        this.out.text("comptime assert ");
        this.name(row.defined);
        this.out.text("[");
        quote(this.out, row.name);
        this.out.text("](), ");
        quote(this.out, row.message);
    }

    private repeat(this: mut<Code>, row: While): void {
        const test = row.test;
        this.out.text("while ");
        if (test === null) this.out.text("True");
        else this.expression(test, choiceStrength);
        this.out.text(":");
        this.block(row.body);
    }
}
