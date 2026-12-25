// Patterns, texts and what Node finds, for `test/runtime/pattern.mojo`. A row has its fields behind each other with the character 1
// between them, and ends with the character 2: the pattern, the flags, the text, and the matches with their groups in bytes.
import { writeFileSync } from "node:fs";

const names = await import(new URL("../src/patterns/property-names.ts", import.meta.resolve("@tsonic/host/build")));

// The rules of the edition that are easy to get wrong.
const written = [
    ["^(a?){2}b$", "", ["b", "ab", "aab", "aaab"]], ["(a(b)?)+", "", ["aba", "abab", "c"]], ["^(?:|a)*$", "", ["", "aa", "b"]],
    ["(?<=(\\d+)(\\d+))$", "", ["1053"]], ["(?<=(a))b", "", ["ab"]], ["(?<=\\1(a))b", "", ["aab", "ab"]], ["\\k<n>(?<n>a)", "", ["a", "aa"]],
    ["(?=(a+))a*b\\1", "", ["baaabac"]], ["(?!(a))b\\1", "", ["b", "ab"]], ["(.*?)a(?!(a+)b\\2c)\\2(.*)", "", ["baaabaac"]],
    ["(z)((a+)?(b+)?(c))*", "", ["zaacbbbcac"]], ["(?:a*?)*?b", "", ["aab"]], ["(?:a?)*?$", "", ["aa"]], ["(a*)*", "", ["b"]], ["(?:){3}x", "", ["x"]],
    ["^.$", "", ["😀", "\n", "\u2028", "é"]], ["^.$", "s", ["\n", "\u2028"]], ["^b$", "m", ["a\nb\nc", "a\r\nb", "ab"]], ["\\bk\\b", "i", ["K", "a K", "ſk"]],
    ["[^\\W]", "i", ["ſ", "K", "é"]], ["\\W", "i", ["ſ", "K", "é"]], ["\\P{Lu}", "i", ["A", "a", "1"]], ["[^\\P{Lu}]", "i", ["A", "a", "1"]],
    ["ß", "i", ["ẞ", "SS", "ß"]], ["σ", "i", ["ς", "Σ"]], ["[α-ω]", "i", ["Σ", "ς", "A"]], ["\\u{1F600}|\\uD83D\\uDE01", "", ["😀😁"]], ["\\uD83D", "", ["😀"]],
    ["[^]", "", ["a", "\n", ""]], ["[]", "", ["a", ""]], ["[a-]|[\\-b]", "", ["-", "b"]], ["[\\b]", "", ["\b"]], ["\\cJ\\0", "", ["\n\0"]], ["a{2147483648}", "", ["aa"]],
    ["a{0}b", "", ["ab"]], ["(a){0}b\\1", "", ["ab"]], ["a{2,3}?", "", ["aaaa"]], ["(?:ab|a)(?:bc|c)?", "", ["abc"]], ["(a|ab)(c|bcd)(d*)", "", ["abcd"]],
];

const letters = ["a", "b", "c", "A", "B", "k", "K", "\u212a", "s", "S", "ſ", "é", "É", "ß", "ẞ", "σ", "ς", "Σ", "😀", "𐐀", "𐐨", "1", "2", "_", " ", "\n", "\u2028", "-", "\ufeff"];

// The same rows in every run.
function dice(seed) {
    let state = seed;
    return count => {
        state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
        return (state >>> 0) % count;
    };
}

function randomPattern(roll) {
    let groups = 0;
    const one = () => letters[roll(letters.length)];
    const shown = () => one().replace(/[\n\u2028-]/u, found => found === "-" ? "-" : "\\u{" + found.codePointAt(0).toString(16) + "}");
    const several = () => ["\\d", "\\D", "\\w", "\\W", "\\s", "\\S", "\\p{Lu}", "\\P{Ll}", "\\p{L}", "\\p{Script=Greek}", "\\p{scx=Latn}"][roll(11)];
    const inSet = () => roll(4) === 0 ? several() : roll(3) === 0 ? ["a-c", "A-Z", "α-ω", "0-9", "😀-😎"][roll(5)] : shown().replace("-", "\\-");
    function part(depth) {
        const kind = roll(depth === 0 ? 7 : 13);
        if (kind < 3) return [shown(), true];
        if (kind === 3) return [several(), true];
        if (kind === 4) return ["[" + (roll(2) ? "^" : "") + Array.from({ length: 1 + roll(3) }, inSet).join("") + "]", true];
        if (kind === 5) return [".", true];
        if (kind === 6) return [["^", "$", "\\b", "\\B"][roll(4)], false];
        if (kind < 9) { groups += 1; return ["(" + ways(depth - 1) + ")", true]; }
        if (kind === 9) return ["(?:" + ways(depth - 1) + ")", true];
        if (kind === 10) return groups === 0 ? ["a", true] : ["\\" + (1 + roll(groups)) + "(?:)", false];
        return [["(?=", "(?!", "(?<=", "(?<!"][roll(4)] + ways(depth - 1) + ")", false];
    }
    const again = () => roll(2) ? "" : ["*", "+", "?", "{2}", "{1,2}", "{0,1}", "{2,}"][roll(7)] + (roll(3) ? "" : "?");
    const run = depth => Array.from({ length: roll(4) }, () => { const [text, repeats] = part(depth); return text + (repeats ? again() : ""); }).join("");
    const ways = depth => Array.from({ length: roll(3) === 0 ? 2 : 1 }, () => run(depth)).join("|");
    return ways(3);
}

// V8 also looks for a match between the two halves of a character, which the edition does not allow with the flag `u`. So each place is
// asked for by itself.
function found(pattern, flags, text) {
    const at = place => place < 0 ? "-1" : String(Buffer.byteLength(text.slice(0, place)));
    const rows = [];
    const expression = new RegExp(pattern, flags + "dyu");
    for (let place = 0; place <= text.length;) {
        expression.lastIndex = place;
        const match = expression.exec(text), size = text.codePointAt(place) > 0xffff ? 2 : 1;
        if (match !== null) rows.push(match.indices.map(range => range === undefined ? "-1:-1" : at(range[0]) + ":" + at(range[1])).join(","));
        place = match === null || match[0].length === 0 ? place + size : place + match[0].length;
    }
    return rows.join(";");
}

function properties(roll) {
    const characters = Array.from({ length: 3000 }, () => {
        const code = roll(3) ? roll(0x3100) : roll(0x20000);
        return code >= 0xd800 && code < 0xe000 ? "a" : String.fromCodePoint(code);
    }).join("");
    const [categories, binary, scripts] = ["categoryNames", "binaryNames", "scriptNames"].map(name => names[name].split(" ").filter(Boolean));
    const rows = [...categories, ...binary].map(name => "\\p{" + name + "}");
    for (const name of scripts) rows.push("\\p{sc=" + name + "}", "\\p{Script_Extensions=" + name + "}");
    return rows.map(text => [text + "+", "", characters]);
}

export function writePatterns(path, count) {
    if (process.versions.unicode !== "17.0") return null;
    const roll = dice(7), rows = written.flatMap(([pattern, flags, texts]) => texts.map(text => [pattern, flags, text]));
    rows.push(...properties(roll));
    while (rows.length < count) {
        const pattern = randomPattern(roll), flags = ["", "i", "m", "s", "im"][roll(5)];
        for (let i = 0; i < 3; i += 1) rows.push([pattern, flags, Array.from({ length: roll(10) }, () => letters[roll(letters.length)]).join("")]);
    }
    // Some random patterns need very long for their text, in every engine that works like this one.
    const quick = rows.flatMap(row => {
        const began = performance.now(), result = found(...row);
        return performance.now() - began < 5 ? [[...row, result]] : [];
    });
    writeFileSync(path, quick.map(row => row.join("\x01") + "\x02").join(""));
    return rows.length;
}
