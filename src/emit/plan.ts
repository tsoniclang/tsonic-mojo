import { move } from "@platform/core";
import { Outline } from "@program/outline";
import { Exits } from "./exits.js";
import { Levels } from "./level.js";
import { Releases } from "./releases.js";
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
    readonly variables: Variables;

    constructor(source: Source) {
        const outline = new Outline(source.code.body);
        const levels = new Levels(outline, source.code.body);
        const spaces = new Spaces(source.code, source.layout.releasing);
        const releases = new Releases(source.code, source.layout.releasing, spaces);
        this.variables = new Variables(source, outline, levels, releases);
        this.exits = new Exits(source, releases, outline);
        this.spaces = move(spaces);
        this.releases = move(releases);
        this.outline = move(outline);
        this.levels = move(levels);
    }
}
