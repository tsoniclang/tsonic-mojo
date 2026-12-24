import type { ImplicitlyCopyable } from "@platform/core";

class RuntimeFile implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) { this.name = name; }
    same(other: RuntimeFile): boolean { return this.name === other.name; }
}

// A function, a type or a constant of the runtime.
class RuntimeName implements ImplicitlyCopyable {
    readonly file: RuntimeFile;
    readonly name: string;
    // Whether it has a body. A program that needs another one is refused.
    readonly written: boolean;
    // Whether its last input is the place in the source, which it needs for a failure.
    readonly placed: boolean;

    constructor(file: RuntimeFile, name: string, written: boolean, placed: boolean) {
        this.file = file;
        this.name = name;
        this.written = written;
        this.placed = placed;
    }
}

export type { RuntimeFile, RuntimeName };

const faultFile = new RuntimeFile("fault");
const armFile = new RuntimeFile("arm");
const numberFile = new RuntimeFile("number");
const numberTextFile = new RuntimeFile("number_text");
const textFile = new RuntimeFile("text");
const positionFile = new RuntimeFile("position");
const blockFile = new RuntimeFile("block");
const placeFile = new RuntimeFile("place");
const listFile = new RuntimeFile("list");
const sliceFile = new RuntimeFile("slice");
const mapFile = new RuntimeFile("map");
const objectFile = new RuntimeFile("object");
const sharedFile = new RuntimeFile("shared");
const mutexFile = new RuntimeFile("mutex");
const loopFile = new RuntimeFile("loop");
const taskFile = new RuntimeFile("task");
const frameFile = new RuntimeFile("frame");
const unknownFile = new RuntimeFile("unknown");
const patternFile = new RuntimeFile("pattern");
const patternCreateFile = new RuntimeFile("pattern_create");
const patternMatchesFile = new RuntimeFile("pattern_matches");

export const runtimeFailure = new RuntimeName(faultFile, "Failure", true, false);
export const runtimeBounds = new RuntimeName(faultFile, "bounds", true, true);
export const runtimeNoclass = new RuntimeName(faultFile, "noclass", true, false);
export const runtimeReport = new RuntimeName(faultFile, "report", true, false);
export const runtimeUnreached = new RuntimeName(faultFile, "unreached", true, false);

export const runtimeUnionwords = new RuntimeName(armFile, "unionwords", true, false);
export const runtimeUnionParts = new RuntimeName(armFile, "UnionParts", true, false);
export const runtimeNoarm = new RuntimeName(armFile, "noarm", true, false);
export const runtimeArmof = new RuntimeName(armFile, "armof", true, false);
export const runtimeMaybearm = new RuntimeName(armFile, "maybearm", true, false);
export const runtimePartsof = new RuntimeName(armFile, "partsof", true, false);
export const runtimeWordsin = new RuntimeName(armFile, "wordsin", true, false);
export const runtimeOptionalof = new RuntimeName(armFile, "optionalof", true, false);
export const runtimeUnionarm = new RuntimeName(armFile, "unionarm", true, false);
export const runtimePutarm = new RuntimeName(armFile, "putarm", true, false);
export const runtimeTakearm = new RuntimeName(armFile, "takearm", true, false);
export const runtimeDroparm = new RuntimeName(armFile, "droparm", true, false);
export const runtimeUnionLoan = new RuntimeName(armFile, "UnionLoan", true, false);
export const runtimeArmloan = new RuntimeName(armFile, "armloan", true, false);
export const runtimeLoanarm = new RuntimeName(armFile, "loanarm", true, false);
export const runtimeMaybeloan = new RuntimeName(armFile, "maybeloan", true, false);
export const runtimeLoanmaybe = new RuntimeName(armFile, "loanmaybe", true, false);
export const runtimeWideLoan = new RuntimeName(armFile, "WideLoan", true, false);
export const runtimeWidearm = new RuntimeName(armFile, "widearm", true, false);
export const runtimeLoanwide = new RuntimeName(armFile, "loanwide", true, false);
export const runtimeMaybewide = new RuntimeName(armFile, "maybewide", true, false);
export const runtimeWidemaybe = new RuntimeName(armFile, "widemaybe", true, false);
export const runtimeNarrowloan = new RuntimeName(armFile, "narrowloan", true, false);

export const runtimeNan32 = new RuntimeName(numberFile, "nan32", true, false);
export const runtimeNan64 = new RuntimeName(numberFile, "nan64", true, false);
export const runtimeInfinity32 = new RuntimeName(numberFile, "infinity32", true, false);
export const runtimeInfinity64 = new RuntimeName(numberFile, "infinity64", true, false);
export const runtimeMagnitude = new RuntimeName(numberFile, "magnitude", true, false);
export const runtimeUnsigned = new RuntimeName(numberFile, "unsigned", true, false);
export const runtimeQuotient = new RuntimeName(numberFile, "quotient", true, false);
export const runtimeRemainder = new RuntimeName(numberFile, "remainder", true, false);
export const runtimeDivide = new RuntimeName(numberFile, "divide", true, true);
export const runtimeModulo = new RuntimeName(numberFile, "modulo", true, true);
export const runtimeRemainder32 = new RuntimeName(numberFile, "remainder32", true, false);
export const runtimeRemainder64 = new RuntimeName(numberFile, "remainder64", true, false);
export const runtimePlus = new RuntimeName(numberFile, "plus", true, true);
export const runtimeMinus = new RuntimeName(numberFile, "minus", true, true);
export const runtimeTimes = new RuntimeName(numberFile, "times", true, true);
export const runtimePower = new RuntimeName(numberFile, "power", true, false);
export const runtimePowerchecked = new RuntimeName(numberFile, "powerchecked", true, true);
export const runtimeNegative = new RuntimeName(numberFile, "negative", true, true);
export const runtimeDivideChecked = new RuntimeName(numberFile, "dividechecked", true, true);
export const runtimeLeft = new RuntimeName(numberFile, "left", true, true);
export const runtimeRight = new RuntimeName(numberFile, "right", true, true);
export const runtimeLeftChecked = new RuntimeName(numberFile, "leftchecked", true, true);
export const runtimeNarrow = new RuntimeName(numberFile, "narrow", true, true);
export const runtimeWhole = new RuntimeName(numberFile, "whole", true, true);

export const runtimeTextof32 = new RuntimeName(numberTextFile, "textof32", true, false);
export const runtimeTextof64 = new RuntimeName(numberTextFile, "textof64", true, false);
export const runtimeNotation = new RuntimeName(numberTextFile, "notation", true, false);
export const runtimeExponentof = new RuntimeName(numberTextFile, "exponentof", true, false);
export const runtimeWithoutexponent = new RuntimeName(numberTextFile, "withoutexponent", true, false);
export const runtimeWithexponent = new RuntimeName(numberTextFile, "withexponent", true, false);
export const runtimeIsdigit = new RuntimeName(numberTextFile, "isdigit", true, false);
export const runtimeDigitsfrom = new RuntimeName(numberTextFile, "digitsfrom", true, false);
export const runtimeSignedfrom = new RuntimeName(numberTextFile, "signedfrom", true, false);
export const runtimeParsenumber = new RuntimeName(numberTextFile, "parsenumber", true, false);
export const runtimeParsewhole = new RuntimeName(numberTextFile, "parsewhole", true, false);
export const runtimeParsefloat = new RuntimeName(numberTextFile, "parsefloat", true, false);

export const runtimePiece = new RuntimeName(textFile, "piece", true, false);
export const runtimeDigits = new RuntimeName(textFile, "digits", true, false);
export const runtimeTruth = new RuntimeName(textFile, "truth", true, false);
export const runtimeJoin = new RuntimeName(textFile, "join", true, false);
export const runtimeJointexts = new RuntimeName(textFile, "jointexts", true, false);
export const runtimeComparetexts = new RuntimeName(textFile, "comparetexts", true, false);
export const runtimeContainstext = new RuntimeName(textFile, "containstext", true, false);
export const runtimeStartstext = new RuntimeName(textFile, "startstext", true, false);
export const runtimeEndstext = new RuntimeName(textFile, "endstext", true, false);
export const runtimeCountbytes = new RuntimeName(textFile, "countbytes", true, false);
export const runtimeCountcharacters = new RuntimeName(textFile, "countcharacters", true, false);
export const runtimeCharacterat = new RuntimeName(textFile, "characterat", true, false);
export const runtimeCharacterwidth = new RuntimeName(textFile, "characterwidth", true, false);
export const runtimeMadetext = new RuntimeName(textFile, "madetext", true, false);
export const runtimeAppendcode = new RuntimeName(textFile, "appendcode", true, false);
export const runtimeCharacterbefore = new RuntimeName(textFile, "characterbefore", true, false);
export const runtimeTrimtext = new RuntimeName(textFile, "trimtext", true, false);
export const runtimeUppertext = new RuntimeName(textFile, "uppertext", true, false);
export const runtimeLowertext = new RuntimeName(textFile, "lowertext", true, false);
export const runtimeFinalsigma = new RuntimeName(textFile, "finalsigma", true, false);
export const runtimeSplittext = new RuntimeName(textFile, "splittext", true, true);
export const runtimeReplaceevery = new RuntimeName(textFile, "replaceevery", true, true);
export const runtimeTextbytes = new RuntimeName(textFile, "textbytes", true, false);
export const runtimeTextfrombytes = new RuntimeName(textFile, "textfrombytes", true, false);
export const runtimeTextfromcode = new RuntimeName(textFile, "textfromcode", true, false);

export const runtimePosition = new RuntimeName(positionFile, "Position", true, false);
export const runtimeSameplace = new RuntimeName(positionFile, "sameplace", true, true);
export const runtimeCompareplaces = new RuntimeName(positionFile, "compareplaces", true, true);
export const runtimeTextstart = new RuntimeName(positionFile, "textstart", true, false);
export const runtimeTextend = new RuntimeName(positionFile, "textend", true, false);
export const runtimeFindplace = new RuntimeName(positionFile, "findplace", true, false);
export const runtimeFindplacefrom = new RuntimeName(positionFile, "findplacefrom", true, true);
export const runtimeFindlastplace = new RuntimeName(positionFile, "findlastplace", true, false);
export const runtimeSlicefrom = new RuntimeName(positionFile, "slicefrom", true, true);
export const runtimeSliceto = new RuntimeName(positionFile, "sliceto", true, true);
export const runtimeOffset16 = new RuntimeName(positionFile, "offset16", true, true);
export const runtimePlace16 = new RuntimeName(positionFile, "place16", true, false);
export const runtimeAfterpart = new RuntimeName(positionFile, "afterpart", true, false);
export const runtimeNextplace = new RuntimeName(positionFile, "nextplace", true, false);
export const runtimePreviousplace = new RuntimeName(positionFile, "previousplace", true, false);
export const runtimeCodeatplace = new RuntimeName(positionFile, "codeatplace", true, false);

export const runtimeAddress = new RuntimeName(blockFile, "Address", true, false);
export const runtimeAddressof = new RuntimeName(blockFile, "addressof", true, false);
export const runtimePlaceat = new RuntimeName(blockFile, "placeat", true, false);
export const runtimeBox = new RuntimeName(blockFile, "Box", true, false);
export const runtimeLendmaybebox = new RuntimeName(blockFile, "lendmaybebox", true, false);
export const runtimeReleases = new RuntimeName(blockFile, "Releases", true, false);
export const runtimeStepbox = new RuntimeName(blockFile, "stepbox", true, false);
export const runtimeStepblock = new RuntimeName(blockFile, "stepblock", true, false);
export const runtimeStepobject = new RuntimeName(blockFile, "stepobject", true, false);
export const runtimeStepmaybe = new RuntimeName(blockFile, "stepmaybe", true, false);
export const runtimeStepmaybebox = new RuntimeName(blockFile, "stepmaybebox", true, false);
export const runtimeSteplist = new RuntimeName(blockFile, "steplist", true, false);
export const runtimeSteparray = new RuntimeName(blockFile, "steparray", true, false);

export const runtimeLend = new RuntimeName(placeFile, "lend", true, false);
export const runtimeLendmut = new RuntimeName(placeFile, "lendmut", true, false);
export const runtimeLendstate = new RuntimeName(placeFile, "lendstate", true, false);
export const runtimeWeaken = new RuntimeName(placeFile, "weaken", true, false);
export const runtimeSameobject = new RuntimeName(placeFile, "sameobject", true, false);
export const runtimeLendmaybe = new RuntimeName(placeFile, "lendmaybe", true, false);
export const runtimeCopymaybe = new RuntimeName(placeFile, "copymaybe", true, false);
export const runtimePlaceas = new RuntimeName(placeFile, "placeas", true, false);
export const runtimeTakefrom = new RuntimeName(placeFile, "takefrom", true, false);
export const runtimeFillplace = new RuntimeName(placeFile, "fillplace", true, false);
export const runtimeExchangeplace = new RuntimeName(placeFile, "exchangeplace", true, false);
export const runtimeTakeOption = new RuntimeName(placeFile, "takeoption", true, false);
export const runtimeFlatoption = new RuntimeName(placeFile, "flatoption", true, false);
export const runtimeForget = new RuntimeName(placeFile, "forget", true, false);
export const runtimeValueas = new RuntimeName(placeFile, "valueas", true, false);
export const runtimeOnwards = new RuntimeName(placeFile, "onwards", true, false);
export const runtimeWhich = new RuntimeName(placeFile, "Which", true, false);
export const runtimeSpace = new RuntimeName(placeFile, "Space", true, false);
export const runtimePlanned = new RuntimeName(placeFile, "Planned", true, false);
export const runtimeReleasemaybe = new RuntimeName(placeFile, "releasemaybe", true, false);
export const runtimeReleaselist = new RuntimeName(placeFile, "releaselist", true, false);
export const runtimeReleasearray = new RuntimeName(placeFile, "releasearray", true, false);

export const runtimePoplast = new RuntimeName(listFile, "poplast", true, false);
export const runtimeRemoveat = new RuntimeName(listFile, "removeat", true, true);
export const runtimeClearplanned = new RuntimeName(listFile, "clearplanned", true, false);
export const runtimeShrinkplanned = new RuntimeName(listFile, "shrinkplanned", true, false);
export const runtimeResizelist = new RuntimeName(listFile, "resizelist", true, false);
export const runtimeResizeplanned = new RuntimeName(listFile, "resizeplanned", true, false);
export const runtimeResizecut = new RuntimeName(listFile, "resizecut", true, false);
export const runtimeAppendcopied = new RuntimeName(listFile, "appendcopied", true, false);
export const runtimeAppendlist = new RuntimeName(listFile, "appendlist", true, false);
export const runtimeAppendarray = new RuntimeName(listFile, "appendarray", true, false);
export const runtimeAppendmoved = new RuntimeName(listFile, "appendmoved", true, false);
export const runtimeTakeelement = new RuntimeName(listFile, "takeelement", true, false);
export const runtimeSkippedof = new RuntimeName(listFile, "skippedof", true, false);
export const runtimeSkippedfrom = new RuntimeName(listFile, "skippedfrom", true, false);
export const runtimeTailof = new RuntimeName(listFile, "tailof", true, false);
export const runtimeSpentlist = new RuntimeName(listFile, "spentlist", true, false);
export const runtimeChanged = new RuntimeName(listFile, "changed", true, false);

export const runtimeViewlist = new RuntimeName(sliceFile, "viewlist", true, false);
export const runtimeViewarray = new RuntimeName(sliceFile, "viewarray", true, false);
export const runtimeReadview = new RuntimeName(sliceFile, "readview", true, false);
export const runtimeCheckindex = new RuntimeName(sliceFile, "checkindex", true, true);
export const runtimePartof = new RuntimeName(sliceFile, "partof", true, true);
export const runtimePartfrom = new RuntimeName(sliceFile, "partfrom", true, true);
export const runtimeSplitcheck = new RuntimeName(sliceFile, "splitcheck", true, true);
export const runtimeFirstpart = new RuntimeName(sliceFile, "firstpart", true, false);
export const runtimeSecondpart = new RuntimeName(sliceFile, "secondpart", true, false);
export const runtimeExchangeat = new RuntimeName(sliceFile, "exchangeat", true, true);

export const runtimeNothingleft = new RuntimeName(mapFile, "nothingleft", true, false);
export const runtimeOrderedMap = new RuntimeName(mapFile, "OrderedMap", true, false);
export const runtimeNeedentry = new RuntimeName(mapFile, "needentry", true, true);
export const runtimeGetcopy = new RuntimeName(mapFile, "getcopy", true, false);
export const runtimeLookvalue = new RuntimeName(mapFile, "lookvalue", true, false);
export const runtimePutentry = new RuntimeName(mapFile, "putentry", true, false);
export const runtimePutplanned = new RuntimeName(mapFile, "putplanned", true, false);
export const runtimeReplaceentry = new RuntimeName(mapFile, "replaceentry", true, false);
export const runtimeStepmap = new RuntimeName(mapFile, "stepmap", true, false);
export const runtimeClearentries = new RuntimeName(mapFile, "clearentries", true, false);
export const runtimeClearmap = new RuntimeName(mapFile, "clearmap", true, false);
export const runtimeReleasemap = new RuntimeName(mapFile, "releasemap", true, false);
export const runtimePresent = new RuntimeName(mapFile, "Present", true, false);
export const runtimeIncludekey = new RuntimeName(mapFile, "includekey", true, false);
export const runtimeExcludekey = new RuntimeName(mapFile, "excludekey", true, false);

export const runtimeObjectof = new RuntimeName(objectFile, "objectof", true, false);
export const runtimeNoobject = new RuntimeName(objectFile, "noobject", true, false);
export const runtimeNewobject = new RuntimeName(objectFile, "newobject", true, false);
export const runtimeKnown = new RuntimeName(objectFile, "known", true, false);
export const runtimeViewobject = new RuntimeName(objectFile, "viewobject", true, false);
export const runtimeKnownview = new RuntimeName(objectFile, "knownview", true, false);
export const runtimeTakeobject = new RuntimeName(objectFile, "takeobject", true, false);
export const runtimeNofunction = new RuntimeName(objectFile, "nofunction", true, false);

export const runtimeCounted = new RuntimeName(sharedFile, "Counted", true, false);
export const runtimeShared = new RuntimeName(sharedFile, "Shared", true, false);
export const runtimeWeak = new RuntimeName(sharedFile, "Weak", true, false);
export const runtimeSharedvalue = new RuntimeName(sharedFile, "sharedvalue", true, false);
export const runtimeWeakof = new RuntimeName(sharedFile, "weakof", true, false);
export const runtimeUpgradeweak = new RuntimeName(sharedFile, "upgradeweak", true, false);
export const runtimeReleaseshared = new RuntimeName(sharedFile, "releaseshared", true, false);
export const runtimeStepshared = new RuntimeName(sharedFile, "stepshared", true, false);

export const runtimeFutexcall = new RuntimeName(mutexFile, "futexcall", true, false);
export const runtimeFutexwait = new RuntimeName(mutexFile, "futexwait", true, false);
export const runtimeFutexwake = new RuntimeName(mutexFile, "futexwake", true, false);
export const runtimeAttempts = new RuntimeName(mutexFile, "attempts", true, false);
export const runtimeCell = new RuntimeName(mutexFile, "cell", true, false);
export const runtimeMutex = new RuntimeName(mutexFile, "Mutex", true, false);
export const runtimeSleep = new RuntimeName(mutexFile, "sleep", true, false);
export const runtimeWake = new RuntimeName(mutexFile, "wake", true, false);
export const runtimeGuard = new RuntimeName(mutexFile, "Guard", true, false);
export const runtimeLockmutex = new RuntimeName(mutexFile, "lockmutex", true, true);

export const runtimeLoop = new RuntimeName(loopFile, "Loop", true, false);
export const runtimeState = new RuntimeName(loopFile, "state", true, false);

export const runtimePending = new RuntimeName(taskFile, "Pending", true, false);

export const runtimeKeep = new RuntimeName(frameFile, "Keep", true, false);
export const runtimeBase = new RuntimeName(frameFile, "Base", true, false);
export const runtimeStep = new RuntimeName(frameFile, "Step", true, false);
export const runtimeStepwaits = new RuntimeName(frameFile, "stepwaits", true, false);
export const runtimeStepitem = new RuntimeName(frameFile, "stepitem", true, false);
export const runtimeStepends = new RuntimeName(frameFile, "stepends", true, false);
export const runtimeStepped = new RuntimeName(frameFile, "Stepped", true, false);
export const runtimeSuspended = new RuntimeName(frameFile, "Suspended", true, false);
export const runtimeHeadat = new RuntimeName(frameFile, "headat", true, false);
export const runtimeMakeframe = new RuntimeName(frameFile, "makeframe", true, false);
export const runtimeClosed = new RuntimeName(frameFile, "closed", true, false);
export const runtimeBeginsequence = new RuntimeName(frameFile, "beginsequence", true, false);
export const runtimeRunframe = new RuntimeName(frameFile, "runframe", true, false);
export const runtimeCloseframe = new RuntimeName(frameFile, "closeframe", true, false);
export const runtimeWaits = new RuntimeName(frameFile, "waits", true, false);
export const runtimeAsks = new RuntimeName(frameFile, "asks", true, false);
export const runtimeReceived = new RuntimeName(frameFile, "received", true, false);
export const runtimeArrived = new RuntimeName(frameFile, "arrived", true, false);
export const runtimeTakeitem = new RuntimeName(frameFile, "takeitem", true, false);
export const runtimeTask = new RuntimeName(frameFile, "Task", true, false);
export const runtimeAsyncSequence = new RuntimeName(frameFile, "AsyncSequence", true, false);
export const runtimeNextitem = new RuntimeName(frameFile, "nextitem", true, false);
export const runtimeNextitemlooped = new RuntimeName(frameFile, "nextitemlooped", true, false);
export const runtimeEndsequence = new RuntimeName(frameFile, "endsequence", true, false);
export const runtimeEndsequencelooped = new RuntimeName(frameFile, "endsequencelooped", true, false);
export const runtimeAnswer = new RuntimeName(frameFile, "Answer", true, false);
export const runtimeAnswers = new RuntimeName(frameFile, "answers", true, true);
export const runtimeFinish = new RuntimeName(frameFile, "finish", true, true);

export const runtimeUnknown = new RuntimeName(unknownFile, "Unknown", true, false);
export const runtimeAbsentvalue = new RuntimeName(unknownFile, "absentvalue", true, false);
export const runtimeTruthvalue = new RuntimeName(unknownFile, "truthvalue", true, false);
export const runtimeTextvalue = new RuntimeName(unknownFile, "textvalue", true, false);
export const runtimeHandlevalue = new RuntimeName(unknownFile, "handlevalue", true, false);
export const runtimeNumbervalue = new RuntimeName(unknownFile, "numbervalue", true, false);
export const runtimeUnknowntext = new RuntimeName(unknownFile, "unknowntext", true, false);
export const runtimeUnknowntruth = new RuntimeName(unknownFile, "unknowntruth", true, false);
export const runtimeUnknownnumber = new RuntimeName(unknownFile, "unknownnumber", true, false);
export const runtimeExactly = new RuntimeName(unknownFile, "exactly", true, false);
export const runtimeExactfloat = new RuntimeName(unknownFile, "exactfloat", true, false);
export const runtimeUnknownabsent = new RuntimeName(unknownFile, "unknownabsent", true, false);

export const runtimeRegExp = new RuntimeName(patternFile, "RegExp", true, false);
export const runtimeLiteralpattern = new RuntimeName(patternFile, "literalpattern", true, false);
export const runtimeMatch = new RuntimeName(patternFile, "Match", true, false);
export const runtimeTestpattern = new RuntimeName(patternFile, "testpattern", true, false);
export const runtimeSearchpattern = new RuntimeName(patternFile, "searchpattern", true, false);
export const runtimeSearchfrom = new RuntimeName(patternFile, "searchfrom", true, true);
export const runtimeRewriting = new RuntimeName(patternFile, "Rewriting", true, false);
export const runtimeSwapfirst = new RuntimeName(patternFile, "swapfirst", true, false);
export const runtimeSwapevery = new RuntimeName(patternFile, "swapevery", true, false);
export const runtimeDividetext = new RuntimeName(patternFile, "dividetext", true, false);
export const runtimeMatchtext = new RuntimeName(patternFile, "matchtext", true, false);
export const runtimeMatchstart = new RuntimeName(patternFile, "matchstart", true, false);
export const runtimeMatchend = new RuntimeName(patternFile, "matchend", true, false);
export const runtimeGrouptext = new RuntimeName(patternFile, "grouptext", true, true);
export const runtimeGroupstart = new RuntimeName(patternFile, "groupstart", true, true);
export const runtimeGroupend = new RuntimeName(patternFile, "groupend", true, true);
export const runtimeNamedtext = new RuntimeName(patternFile, "namedtext", true, true);
export const runtimeNamedstart = new RuntimeName(patternFile, "namedstart", true, true);
export const runtimeNamedend = new RuntimeName(patternFile, "namedend", true, true);

export const runtimeCreatepattern = new RuntimeName(patternCreateFile, "createpattern", true, true);
export const runtimeMatches = new RuntimeName(patternMatchesFile, "Matches", true, false);
export const runtimeFindall = new RuntimeName(patternMatchesFile, "findall", true, false);

// All files that a file imports, directly or through others, with a blank between them. A test compares this with the files.
export function filesFor(file: RuntimeFile): string {
    if (file.same(armFile)) return "fault place";
    if (file.same(numberFile)) return "fault";
    if (file.same(numberTextFile)) return "fault text unicode";
    if (file.same(textFile)) return "fault unicode";
    if (file.same(positionFile)) return "fault text unicode";
    if (file.same(blockFile)) return "count fault place";
    if (file.same(listFile)) return "fault place slice";
    if (file.same(sliceFile)) return "fault place";
    if (file.same(mapFile)) return "block count fault place";
    if (file.same(objectFile)) return "block count fault place";
    if (file.same(sharedFile)) return "block count fault place";
    if (file.same(unknownFile)) return "block count fault place";
    if (file.same(mutexFile)) return "fault place";
    if (file.same(loopFile)) return "block count fault frame inbox place poller pool task";
    if (file.same(taskFile)) return "block count fault frame inbox loop place poller pool";
    if (file.same(frameFile)) return "block count fault inbox loop place poller pool task";
    if (file.same(patternFile)) return "fault pattern_search pattern_steps place position text unicode";
    if (file.same(patternCreateFile)) return "arm block count fault list map number pattern pattern_reader pattern_search pattern_steps place position slice text unicode";
    if (file.same(patternMatchesFile)) return "block count fault frame inbox loop pattern pattern_search pattern_steps place poller pool position task text unicode";
    return "";
}
