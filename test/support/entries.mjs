// The accepted libraries without an entry of which the shared case does not say what they export. No main module of them exports a
// function without type parameters.
const names = {
    "classes/class-constants": ["same", "private-in-both-files"],
    "constants/text-costs": ["loop-over-32768-characters", "walk-with-next", "beginning-of-a-long-text", "differs-at-unit-63",
        "differs-at-unit-64", "one-text-ends-at-unit-63", "equal-up-to-unit-64", "end-of-the-text-differs-at-unit-64",
        "order-at-unit-64", "characters-of-two-units-differ-after-62-units", "characters-of-two-units-differ-after-63-units",
        "many-comparisons-that-end-at-once", "no-elements", "one-element", "two-elements"],
    "generics/containers": ["a-parameter-that-no-field-uses"],
    "generics/shape-bounds": ["parameter-with-more-fields", "method-that-asks-for-fewer-fields"],
    "interfaces/interface-duties": ["interface-of-generic-class-2"],
    "loans/open-types": ["a-value-without-a-loan", "a-result-of-another-open-type", "an-element-for-a-list-of-the-caller",
        "an-input-that-a-task-keeps"],
    "modules/ambient": ["type-and-interface"],
    "modules/form-classes": ["same-class", "private-members", "own-type-in-members", "class-with-parameter"],
    "modules/form-declared": ["private-field-between-two-others", "another-private-field", "private-constructor",
        "one-class-with-two-names", "class-under-the-same-other-name", "interface-and-alias-from-another-module",
        "class-that-both-pass-on"],
    "modules/form-imports": ["passed-on", "value-from-another-module", "name-of-the-language"],
    "modules/form-signatures": ["other-names", "bounds-as-a-set", "same-shape", "number-parameter"],
    "modules/form-types": ["same-interface", "same-alias", "same-default", "alias-with-parameter", "union-of-own-classes", "same-value",
        "array", "hidden-constant", "array-values", "absent-and-union", "the-same-entries"],
    "modules/forms": ["nothing-exported", "mistake-in-method", "fields-not-set"],
    "modules/left-out-functions": ["both-named", "overload-by-its-types"],
    "modules/library-class-heads": ["owner-that-is-not-used"],
    "ownership/known-arms": ["an-unknown-class"],
    "ownership/open-ownership": ["finish-in-shared-storage-7", "finish-in-shared-storage-9", "unfinished-result-1",
        "unfinished-result-2", "unfinished-result-5"],
    "unions/never": ["ends-with-method-of-a-bound"],
};

export const withoutEntry = new Set(Object.entries(names).flatMap(([file, cases]) => cases.map(name => file + ":" + name)));
