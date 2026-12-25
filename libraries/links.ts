// The function of Mojo behind each id, and what a call of it needs.
// Not here: which functions are used (`command/links`), the text of the call (`src/emit/library`).
// Design: LLD 06 section 7.

export class CallbackLink {
    readonly input: uint32;
    readonly module: string;
    readonly trait: string;

    constructor(input: uint32, module: string, trait: string) {
        this.input = input;
        this.module = module;
        this.trait = trait;
    }
}

export class NativeLink {
    callbacks: CallbackLink[];
    readonly id: string;
    // The module that defines it, for example `std.math.math`.
    readonly module: string;
    // The struct of a method and of a constructor. Empty for a function of the module.
    readonly owner: string;
    readonly name: string;
    // One conversion for each input, and the last one for the result. An empty text is none.
    readonly conversions: string[];
    readonly raises: boolean;
    // Whether the first input is the loop of the thread.
    readonly looped: boolean;
    // The struct with what stays between two calls, or empty.
    readonly state: string;

    constructor(id: string, module: string, owner: string, name: string, conversions: owned<string[]>, raises: boolean, looped: boolean, state: string) {
        this.callbacks = [];
        this.id = id;
        this.module = module;
        this.owner = owner;
        this.name = name;
        this.conversions = move(conversions);
        this.raises = raises;
        this.looped = looped;
        this.state = state;
    }
}
