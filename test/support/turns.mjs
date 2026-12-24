// The runtime for the shared cases. Their results were taken on JavaScript, where a body that waits for a task always goes on in a
// later turn. Mojo goes on at once if the task has ended, so no task of a case would ever be closed while it waits.
import { readFileSync, writeFileSync } from "node:fs";

const changes = [
    [`    if inner.answered:
        return False
    inner.waiter = addressof(head)
    head.state = state
`, `    if head.state == state:
        head.state = 0
        return False
    if inner.answered:
        head.waits = True
    else:
        inner.waiter = addressof(head)
    head.state = state
`],
    ["    var spot: Int\n", "    var spot: Int\n    var waits: Bool\n"],
    ["        self.spot = -1\n        self.failure", "        self.spot = -1\n        self.waits = False\n        self.failure"],
    [`        if found == stepwaits:
            return
`, `        if found == stepwaits:
            if head.waits:
                head.waits = False
                loop.queue(at)
            return
`],
];

export function waitAlways(path) {
    let text = readFileSync(path, "utf8");
    for (const [before, after] of changes) {
        if (text.split(before).length !== 2) throw new Error("The runtime has changed: " + before);
        text = text.replace(before, () => after);
    }
    writeFileSync(path, text);
}
