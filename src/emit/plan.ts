import { Id } from "@base/id";
import type { Slot } from "@core/slot";
import { move, type mut, type uint32 } from "@platform/core";
import { Exits } from "@program/exits";
import { Outline } from "@program/outline";
import { Releases } from "@program/releases";
import { Homes } from "./home.js";
import { Levels } from "./level.js";
import { Literals } from "./literal.js";
import { Points } from "./point.js";
import type { Source } from "./source.js";
import { Spaces } from "./space.js";
import { Variables } from "./variable.js";

// What is known about a body before it is written.
export class Plan {
    readonly outline: Outline;
    readonly spaces: Spaces;
    readonly releases: Releases;
    readonly exits: Exits;
    readonly levels: Levels;
    readonly literals: Literals;
    readonly variables: Variables;
    readonly points: Points;
    readonly homes: Homes;

    constructor(source: mut<Source>) {
        const outline = new Outline(source.code.body);
        const levels = new Levels(outline, source.code.body);
        const points = new Points(outline, levels, source.code.body);
        const literals = new Literals(source, outline, points);
        const object = source.object;
        const spaces = new Spaces(source.code, source.layout.releasing, object);
        const releases = new Releases(source.code, source.layout.releasing.owners, spaces.kept(source.code, source.layout.releasing));
        const variables = new Variables(source, outline, levels, releases, literals);
        let homes = new Homes(source, outline, levels, points, variables);
        homes.join(spaces);
        for (let position: uint32 = 0; position < source.code.body.rows.slots.count(); position += 1) {
            const slot = new Id<Slot>(position);
            if (homes.field(slot)) source.hold(slot);
        }
        this.exits = new Exits(source.code, source.program.types, source.layout.releasing.owners, releases, outline);
        this.literals = move(literals);
        this.variables = move(variables);
        this.points = move(points);
        this.homes = move(homes);
        this.spaces = move(spaces);
        this.releases = move(releases);
        this.outline = move(outline);
        this.levels = move(levels);
    }
}
