import { Id } from "@base/identity/id";
import type { ClassLayout } from "@core/storage/layout";
import type { Origin } from "@core/storage/origin";
import { is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Reach } from "@program/targets/reach";
import { Refusal, siteOf } from "@program/targets/refusal";
import { kindBoolean, kindList, kindString, numeric, produces, kindCallable } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { typeName } from "../layout/shape.js";
import { concat } from "../platform/format.js";
import { RuntimeName } from "../runtime/catalog.js";
import type { SuppliedLinks } from "./links.js";

// A declaration can be used at a number of types. Report the call that selected this instance.
function useOf(program: Program, reach: Reach, row: ClassLayout): Origin {
    for (let i: uint32 = 0; i < reach.externals.count(); i += 1) {
        const site = program.rows.externals.at(reach.externals.at(i));
        const owner = site.application.owner;
        if (owner !== null && row.type.same(owner) || row.type.same(site.signature.result)) return rowAt(reach.origins, i);
    }
    return row.origin;
}

function shown(program: Program, type: TypeId): string {
    const row = program.rows.classLayout(type);
    if (row !== null) return row.name;
    const kind = program.types.kind(type);
    if (kind.same(kindList)) return concat(shown(program, program.types.argument(type, 0)), "[]");
    if (kind.same(kindCallable)) return "a function";
    if (produces(kind)) return "a task or sequence";
    const name = typeName(program, type);
    if (name === null) return "a type of the program";
    if (is<RuntimeName>(name)) return name.name;
    return name.name;
}

// These are the traits of the actual Mojo representation. Every planned release is checked before its bounds.
function satisfies(program: Program, layout: Layout, type: TypeId, trait: string, links: SuppliedLinks): boolean {
    if (trait === "Movable" || trait === "Deinitable" || trait === "AnyType") return true;
    const kind = program.types.kind(type);
    const row = program.rows.classLayout(type);
    const external = row === null ? null : row.form.external;
    if (external !== null && links.conforms(external, trait)) return true;
    const scalar = numeric(kind) !== null || kind.same(kindBoolean);
    const plain = scalar || kind.same(kindString);
    if (trait === "Copyable") return plain || program.copies(type) || layout.bits.has(type);
    if (trait === "ImplicitlyCopyable") return plain;
    if (trait === "TrivialRegisterPassable") return scalar;
    if (trait === "Identifiable") return row !== null && external !== null && row.form.compares;
    return plain && (trait === "Equatable" || trait === "Hashable" || trait === "Stringable" || trait === "Writable");
}

function missing(program: Program, layout: Layout, row: ClassLayout, links: SuppliedLinks): string | null {
    const id = row.form.external;
    if (id === null) return null;
    const count = program.types.argumentCount(row.type);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = program.types.argument(row.type, i);
        if (layout.releasing.requiresPlan(type)) {
            return concat(concat(row.name, " cannot hold "), concat(shown(program, type), " with a planned release. Keep the owner in Tsonic"));
        }
    }
    for (let i: uint32 = 0; i < rowCount(links.required); i += 1) {
        const bound = rowAt(links.required, i);
        if (bound.id !== id) continue;
        if (bound.position >= count) return concat(row.name, " has no such parameter");
        const type = program.types.argument(row.type, bound.position);
        if (!satisfies(program, layout, type, bound.trait, links)) {
            return concat(concat(row.name, " requires "), concat(bound.trait, concat(" for ", shown(program, type))));
        }
    }
    return null;
}

export function checkArguments(program: Program, layout: Layout, reach: Reach, links: SuppliedLinks): Refusal | null {
    for (let i: uint32 = 0; i < program.rows.classes.count(); i += 1) {
        const row = program.rows.classes.at(new Id<ClassLayout>(i));
        if (row.form.external === null || program.types.argumentCount(row.type) === 0) continue;
        const problem = missing(program, layout, row, links);
        if (problem !== null) return new Refusal("MOJO_LINK", problem, siteOf(program, useOf(program, reach, row)));
    }
    return null;
}
