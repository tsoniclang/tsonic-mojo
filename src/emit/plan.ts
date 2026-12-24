import { move } from "@platform/core";
import { Exits } from "@program/exits";
import { Outline } from "@program/outline";
import { Releases } from "@program/releases";
import { Levels } from "./level.js";
import { Literals } from "./literal.js";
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

    constructor(source: Source) {
        const outline = new Outline(source.code.body);
        const levels = new Levels(outline, source.code.body);
        const literals = new Literals(source, outline);
        const object = source.object;
        const spaces = new Spaces(source.code, source.layout.releasing, object);
        const releases = new Releases(source.code, source.layout.releasing.owners, spaces.kept(source.code, source.layout.releasing));
        this.variables = new Variables(source, outline, levels, releases, literals);
        this.exits = new Exits(source.code, source.program.types, source.layout.releasing.owners, releases, outline);
        this.literals = move(literals);
        this.spaces = move(spaces);
        this.releases = move(releases);
        this.outline = move(outline);
        this.levels = move(levels);
    }
}
