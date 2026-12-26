import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { KernelLaunch } from "@program/rows/kernels";
import type { TypeId } from "@types/rows/type-rows";
import { fieldAt } from "../../layout/class.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { copyBits, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Associated, type Type } from "../../tree/type.js";
import { type ExpressionId, integer, invoke, member, method2, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { valueType } from "./typing.js";

// Plain fields retain their usual types. Only a layout containing encoded state needs another struct.
export function deviceForm(link: mut<Link>, type: TypeId): Id<Type> {
    const known = link.gpu.forms.lookup(type.position, 0);
    if (known !== null) return new Id<Type>(known);
    const host = valueType(link, type);
    const layout = link.program.rows.classLayout(type);
    if (layout !== null && layout.form.encoded) {
        const form = link.plain(new Associated(host, "DeviceType"));
        link.gpu.forms.insert(type.position, 0, form.position);
        return form;
    }
    const members = link.program.rows.fieldsOf(type);
    if (members === null || (layout !== null && layout.form.external !== null)) return host;
    let fields = new IdList<StructField>();
    let changed = false;
    for (let i: uint32 = 0; i < members.count; i += 1) {
        const field = fieldAt(link.program, type, i);
        const original = valueType(link, field.type);
        const device = deviceForm(link, field.type);
        if (!device.same(original)) changed = true;
        fields.append(link.tree.fields.add(new StructField(field.name, device)));
    }
    if (!changed) return host;
    const binding = link.tree.bindings.add(new Binding("DeviceValue"));
    const form = new StructForm(false, false, copyBits, null, null);
    const parts = link.tree.fields.run(fields);
    const methods = link.tree.methods.run(new IdList<Method>());
    link.item(new StructItem(binding, form, parts, methods));
    const result = link.plain(binding);
    link.gpu.forms.insert(type.position, 0, result.position);
    return result;
}

export function active(link: Link, launch: KernelLaunch, guard: uint32): boolean {
    for (let current = guard; current !== 0; ) {
        const test = rowAt(launch.plan.guards, current - 1);
        if (link.gpu.answer(link.program, test.name) !== test.positive) return false;
        current = test.outer;
    }
    return true;
}

export class Projection implements ImplicitlyCopyable {
    readonly plan: ExpressionId;
    readonly capture: uint32;
    readonly path: uint32;

    constructor(plan: ExpressionId, capture: uint32, path: uint32) {
        this.plan = plan;
        this.capture = capture;
        this.path = path;
    }

    // Some accesses name the wrapper and others name the encoded field itself.
    part(launch: KernelLaunch, index: uint32): Projection {
        for (let i: uint32 = 0; i < rowCount(launch.plan.fields); i += 1) {
            const field = rowAt(launch.plan.fields, i);
            if (field.outer === this.path && field.position === index) return new Projection(this.plan, this.capture, i + 1);
        }
        return new Projection(this.plan, this.capture, this.path);
    }

    mode(link: Link, launch: KernelLaunch): uint32 {
        let mode: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(launch.plan.accesses); i += 1) {
            const access = rowAt(launch.plan.accesses, i);
            if (access.capture !== this.capture || access.path !== this.path || !active(link, launch, access.guard)) continue;
            if (access.role === "cells") return 3;
            mode = access.role === "read" ? 1 : 2;
        }
        return mode;
    }
}

// Encode the leaves independently and rebuild the aggregate in field order.
export function encode(link: mut<Link>, launch: KernelLaunch, at: Projection, type: TypeId, value: ExpressionId): ExpressionId {
    const form = link.gpu.forms.lookup(type.position, 0);
    if (form === null) return value;
    const layout = link.program.rows.classLayout(type);
    if (layout !== null && layout.form.encoded) {
        const access = at.mode(link, launch);
        const mode = integer(link.tree, access);
        return method2(link.tree, at.plan, "encode", value, mode);
    }
    const fields = link.program.rows.fieldsOf(type);
    if (fields === null) return value;
    let inputs = new IdList<Expression>();
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = fieldAt(link.program, type, i);
        const part = member(link.tree, value, field.name);
        inputs.append(encode(link, launch, at.part(launch, i), field.type, part));
    }
    const make = typeValue(link.tree, new Id<Type>(form));
    return invoke(link.tree, make, inputs);
}
