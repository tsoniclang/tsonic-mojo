// The module and the id of each declaration of a package.
// Not here: names that a package passes on, which `describe` adds with the paths of `mojo doc`.
// Design: LLD 06 section 4.

// `std.collections.string.string` for the path `/std/collections/string/string/String`.
export function moduleOf(path: string): string {
    const parts = path.split("/");
    return parts.slice(1, parts.count - 1).join(".");
}

// The last name of a path.
export function nameOf(path: string): string {
    const parts = path.split("/");
    return parts[parts.count - 1];
}

// The id of a type.
export function typeId(module: string, name: string): string { return `${module}#${name}`; }

// The id of an overload. The signature is part of it, so two overloads have two ids. `owner` is `null` for a function of the module.
export function functionId(module: string, owner: string | null, signature: string): string {
    return owner === null ? `${module}#${signature}` : `${module}#${owner}.${signature}`;
}

// A module `__init__` is the package itself.
export function modulePath(folder: string, name: string): string { return name === "__init__" ? folder : `${folder}.${name}`; }
