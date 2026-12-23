import { BodyList } from "@program/body-list";
import type { Program } from "@program/program";
import { TypeContents } from "@program/type-contents";

// What is known about a whole program before a module is written.
export class Layout {
    readonly bodies: BodyList;
    readonly contents: TypeContents;

    constructor(program: Program) {
        this.bodies = new BodyList(program);
        this.contents = new TypeContents(program);
    }
}
