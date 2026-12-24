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
    // Whether its last input is the place in the source, which it needs for a failure.
    readonly placed: boolean;

    constructor(file: RuntimeFile, name: string, placed: boolean) {
        this.file = file;
        this.name = name;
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

export const runtimeFailure = new RuntimeName(faultFile, "Failure", false);
export const runtimeBounds = new RuntimeName(faultFile, "bounds", true);
export const runtimeNoclass = new RuntimeName(faultFile, "noclass", false);
export const runtimeReport = new RuntimeName(faultFile, "report", false);
export const runtimeUnreached = new RuntimeName(faultFile, "unreached", false);

export const runtimeUnionwords = new RuntimeName(armFile, "unionwords", false);
export const runtimeUnionParts = new RuntimeName(armFile, "UnionParts", false);
export const runtimeNoarm = new RuntimeName(armFile, "noarm", false);
export const runtimeArmof = new RuntimeName(armFile, "armof", false);
export const runtimeMaybearm = new RuntimeName(armFile, "maybearm", false);
export const runtimePartsof = new RuntimeName(armFile, "partsof", false);
export const runtimeWordsin = new RuntimeName(armFile, "wordsin", false);
export const runtimeOptionalof = new RuntimeName(armFile, "optionalof", false);
export const runtimeUnionarm = new RuntimeName(armFile, "unionarm", false);
export const runtimePutarm = new RuntimeName(armFile, "putarm", false);
export const runtimeTakearm = new RuntimeName(armFile, "takearm", false);
export const runtimeDroparm = new RuntimeName(armFile, "droparm", false);
export const runtimeUnionLoan = new RuntimeName(armFile, "UnionLoan", false);
export const runtimeArmloan = new RuntimeName(armFile, "armloan", false);
export const runtimeLoanarm = new RuntimeName(armFile, "loanarm", false);
export const runtimeMaybeloan = new RuntimeName(armFile, "maybeloan", false);
export const runtimeLoanmaybe = new RuntimeName(armFile, "loanmaybe", false);
export const runtimeWideLoan = new RuntimeName(armFile, "WideLoan", false);
export const runtimeWidearm = new RuntimeName(armFile, "widearm", false);
export const runtimeLoanwide = new RuntimeName(armFile, "loanwide", false);
export const runtimeMaybewide = new RuntimeName(armFile, "maybewide", false);
export const runtimeWidemaybe = new RuntimeName(armFile, "widemaybe", false);
export const runtimeNarrowloan = new RuntimeName(armFile, "narrowloan", false);

export const runtimeNan32 = new RuntimeName(numberFile, "nan32", false);
export const runtimeNan64 = new RuntimeName(numberFile, "nan64", false);
export const runtimeInfinity32 = new RuntimeName(numberFile, "infinity32", false);
export const runtimeInfinity64 = new RuntimeName(numberFile, "infinity64", false);
export const runtimeMagnitude = new RuntimeName(numberFile, "magnitude", false);
export const runtimeUnsigned = new RuntimeName(numberFile, "unsigned", false);
export const runtimeQuotient = new RuntimeName(numberFile, "quotient", false);
export const runtimeRemainder = new RuntimeName(numberFile, "remainder", false);
export const runtimeDivide = new RuntimeName(numberFile, "divide", true);
export const runtimeModulo = new RuntimeName(numberFile, "modulo", true);
export const runtimeRemainder32 = new RuntimeName(numberFile, "remainder32", false);
export const runtimeRemainder64 = new RuntimeName(numberFile, "remainder64", false);
export const runtimePlus = new RuntimeName(numberFile, "plus", true);
export const runtimeMinus = new RuntimeName(numberFile, "minus", true);
export const runtimeTimes = new RuntimeName(numberFile, "times", true);
export const runtimePower = new RuntimeName(numberFile, "power", false);
export const runtimePowerchecked = new RuntimeName(numberFile, "powerchecked", true);
export const runtimeNegative = new RuntimeName(numberFile, "negative", true);
export const runtimeDivideChecked = new RuntimeName(numberFile, "dividechecked", true);
export const runtimeLeft = new RuntimeName(numberFile, "left", true);
export const runtimeRight = new RuntimeName(numberFile, "right", true);
export const runtimeLeftChecked = new RuntimeName(numberFile, "leftchecked", true);
export const runtimeNarrow = new RuntimeName(numberFile, "narrow", true);
export const runtimeWhole = new RuntimeName(numberFile, "whole", true);

export const runtimeTextof32 = new RuntimeName(numberTextFile, "textof32", false);
export const runtimeTextof64 = new RuntimeName(numberTextFile, "textof64", false);
export const runtimeNotation = new RuntimeName(numberTextFile, "notation", false);
export const runtimeExponentof = new RuntimeName(numberTextFile, "exponentof", false);
export const runtimeWithoutexponent = new RuntimeName(numberTextFile, "withoutexponent", false);
export const runtimeWithexponent = new RuntimeName(numberTextFile, "withexponent", false);
export const runtimeIsdigit = new RuntimeName(numberTextFile, "isdigit", false);
export const runtimeDigitsfrom = new RuntimeName(numberTextFile, "digitsfrom", false);
export const runtimeSignedfrom = new RuntimeName(numberTextFile, "signedfrom", false);
export const runtimeParsenumber = new RuntimeName(numberTextFile, "parsenumber", false);
export const runtimeParsewhole = new RuntimeName(numberTextFile, "parsewhole", false);
export const runtimeParsefloat = new RuntimeName(numberTextFile, "parsefloat", false);

export const runtimePiece = new RuntimeName(textFile, "piece", false);
export const runtimeDigits = new RuntimeName(textFile, "digits", false);
export const runtimeTruth = new RuntimeName(textFile, "truth", false);
export const runtimeJoin = new RuntimeName(textFile, "join", false);
export const runtimeJointexts = new RuntimeName(textFile, "jointexts", false);
export const runtimeComparetexts = new RuntimeName(textFile, "comparetexts", false);
export const runtimeContainstext = new RuntimeName(textFile, "containstext", false);
export const runtimeStartstext = new RuntimeName(textFile, "startstext", false);
export const runtimeEndstext = new RuntimeName(textFile, "endstext", false);
export const runtimeCountbytes = new RuntimeName(textFile, "countbytes", false);
export const runtimeCountcharacters = new RuntimeName(textFile, "countcharacters", false);
export const runtimeCharacterat = new RuntimeName(textFile, "characterat", false);
export const runtimeCharacterwidth = new RuntimeName(textFile, "characterwidth", false);
export const runtimeMadetext = new RuntimeName(textFile, "madetext", false);
export const runtimeAppendcode = new RuntimeName(textFile, "appendcode", false);
export const runtimeCharacterbefore = new RuntimeName(textFile, "characterbefore", false);
export const runtimeTrimtext = new RuntimeName(textFile, "trimtext", false);
export const runtimeUppertext = new RuntimeName(textFile, "uppertext", false);
export const runtimeLowertext = new RuntimeName(textFile, "lowertext", false);
export const runtimeFinalsigma = new RuntimeName(textFile, "finalsigma", false);
export const runtimeSplittext = new RuntimeName(textFile, "splittext", true);
export const runtimeReplaceevery = new RuntimeName(textFile, "replaceevery", true);
export const runtimeTextbytes = new RuntimeName(textFile, "textbytes", false);
export const runtimeTextfrombytes = new RuntimeName(textFile, "textfrombytes", false);
export const runtimeTextfromcode = new RuntimeName(textFile, "textfromcode", false);

export const runtimePosition = new RuntimeName(positionFile, "Position", false);
export const runtimeSameplace = new RuntimeName(positionFile, "sameplace", true);
export const runtimeCompareplaces = new RuntimeName(positionFile, "compareplaces", true);
export const runtimeTextstart = new RuntimeName(positionFile, "textstart", false);
export const runtimeTextend = new RuntimeName(positionFile, "textend", false);
export const runtimeFindplace = new RuntimeName(positionFile, "findplace", false);
export const runtimeFindplacefrom = new RuntimeName(positionFile, "findplacefrom", true);
export const runtimeFindlastplace = new RuntimeName(positionFile, "findlastplace", false);
export const runtimeSlicefrom = new RuntimeName(positionFile, "slicefrom", true);
export const runtimeSliceto = new RuntimeName(positionFile, "sliceto", true);
export const runtimeOffset16 = new RuntimeName(positionFile, "offset16", true);
export const runtimePlace16 = new RuntimeName(positionFile, "place16", false);
export const runtimeAfterpart = new RuntimeName(positionFile, "afterpart", false);
export const runtimeNextplace = new RuntimeName(positionFile, "nextplace", false);
export const runtimePreviousplace = new RuntimeName(positionFile, "previousplace", false);
export const runtimeCodeatplace = new RuntimeName(positionFile, "codeatplace", false);

export const runtimeAddress = new RuntimeName(blockFile, "Address", false);
export const runtimeAddressof = new RuntimeName(blockFile, "addressof", false);
export const runtimePlaceat = new RuntimeName(blockFile, "placeat", false);
export const runtimeBox = new RuntimeName(blockFile, "Box", false);
export const runtimeLendmaybebox = new RuntimeName(blockFile, "lendmaybebox", false);
export const runtimeReleases = new RuntimeName(blockFile, "Releases", false);
export const runtimeStepbox = new RuntimeName(blockFile, "stepbox", false);
export const runtimeStepblock = new RuntimeName(blockFile, "stepblock", false);
export const runtimeStepobject = new RuntimeName(blockFile, "stepobject", false);
export const runtimeStepmaybe = new RuntimeName(blockFile, "stepmaybe", false);
export const runtimeStepmaybebox = new RuntimeName(blockFile, "stepmaybebox", false);
export const runtimeSteplist = new RuntimeName(blockFile, "steplist", false);
export const runtimeSteparray = new RuntimeName(blockFile, "steparray", false);

export const runtimeLend = new RuntimeName(placeFile, "lend", false);
export const runtimeLendmut = new RuntimeName(placeFile, "lendmut", false);
export const runtimeLendstate = new RuntimeName(placeFile, "lendstate", false);
export const runtimeWeaken = new RuntimeName(placeFile, "weaken", false);
export const runtimeSameobject = new RuntimeName(placeFile, "sameobject", false);
export const runtimeLendmaybe = new RuntimeName(placeFile, "lendmaybe", false);
export const runtimeCopymaybe = new RuntimeName(placeFile, "copymaybe", false);
export const runtimePlaceas = new RuntimeName(placeFile, "placeas", false);
export const runtimeTakefrom = new RuntimeName(placeFile, "takefrom", false);
export const runtimeFillplace = new RuntimeName(placeFile, "fillplace", false);
export const runtimeExchangeplace = new RuntimeName(placeFile, "exchangeplace", false);
export const runtimeTakeOption = new RuntimeName(placeFile, "takeoption", false);
export const runtimeFlatoption = new RuntimeName(placeFile, "flatoption", false);
export const runtimeForget = new RuntimeName(placeFile, "forget", false);
export const runtimeValueas = new RuntimeName(placeFile, "valueas", false);
export const runtimeOnwards = new RuntimeName(placeFile, "onwards", false);
export const runtimeWhich = new RuntimeName(placeFile, "Which", false);
export const runtimeSpace = new RuntimeName(placeFile, "Space", false);
export const runtimePlanned = new RuntimeName(placeFile, "Planned", false);
export const runtimeReleasemaybe = new RuntimeName(placeFile, "releasemaybe", false);
export const runtimeReleaselist = new RuntimeName(placeFile, "releaselist", false);
export const runtimeReleasearray = new RuntimeName(placeFile, "releasearray", false);

export const runtimePoplast = new RuntimeName(listFile, "poplast", false);
export const runtimeRemoveat = new RuntimeName(listFile, "removeat", true);
export const runtimeClearplanned = new RuntimeName(listFile, "clearplanned", false);
export const runtimeShrinkplanned = new RuntimeName(listFile, "shrinkplanned", false);
export const runtimeResizelist = new RuntimeName(listFile, "resizelist", false);
export const runtimeResizeplanned = new RuntimeName(listFile, "resizeplanned", false);
export const runtimeResizecut = new RuntimeName(listFile, "resizecut", false);
export const runtimeAppendcopied = new RuntimeName(listFile, "appendcopied", false);
export const runtimeAppendlist = new RuntimeName(listFile, "appendlist", false);
export const runtimeAppendarray = new RuntimeName(listFile, "appendarray", false);
export const runtimeAppendmoved = new RuntimeName(listFile, "appendmoved", false);
export const runtimeTakeelement = new RuntimeName(listFile, "takeelement", false);
export const runtimeSkippedof = new RuntimeName(listFile, "skippedof", false);
export const runtimeSkippedfrom = new RuntimeName(listFile, "skippedfrom", false);
export const runtimeTailof = new RuntimeName(listFile, "tailof", false);
export const runtimeSpentlist = new RuntimeName(listFile, "spentlist", false);
export const runtimeChanged = new RuntimeName(listFile, "changed", false);

export const runtimeViewlist = new RuntimeName(sliceFile, "viewlist", false);
export const runtimeViewarray = new RuntimeName(sliceFile, "viewarray", false);
export const runtimeReadview = new RuntimeName(sliceFile, "readview", false);
export const runtimeCheckindex = new RuntimeName(sliceFile, "checkindex", true);
export const runtimePartof = new RuntimeName(sliceFile, "partof", true);
export const runtimePartfrom = new RuntimeName(sliceFile, "partfrom", true);
export const runtimeSplitcheck = new RuntimeName(sliceFile, "splitcheck", true);
export const runtimeFirstpart = new RuntimeName(sliceFile, "firstpart", false);
export const runtimeSecondpart = new RuntimeName(sliceFile, "secondpart", false);
export const runtimeExchangeat = new RuntimeName(sliceFile, "exchangeat", true);

export const runtimeNothingleft = new RuntimeName(mapFile, "nothingleft", false);
export const runtimeOrderedMap = new RuntimeName(mapFile, "OrderedMap", false);
export const runtimeNeedentry = new RuntimeName(mapFile, "needentry", true);
export const runtimeGetcopy = new RuntimeName(mapFile, "getcopy", false);
export const runtimeLookvalue = new RuntimeName(mapFile, "lookvalue", false);
export const runtimePutentry = new RuntimeName(mapFile, "putentry", false);
export const runtimePutplanned = new RuntimeName(mapFile, "putplanned", false);
export const runtimeReplaceentry = new RuntimeName(mapFile, "replaceentry", false);
export const runtimeStepmap = new RuntimeName(mapFile, "stepmap", false);
export const runtimeClearentries = new RuntimeName(mapFile, "clearentries", false);
export const runtimeClearmap = new RuntimeName(mapFile, "clearmap", false);
export const runtimeReleasemap = new RuntimeName(mapFile, "releasemap", false);
export const runtimePresent = new RuntimeName(mapFile, "Present", false);
export const runtimeIncludekey = new RuntimeName(mapFile, "includekey", false);
export const runtimeExcludekey = new RuntimeName(mapFile, "excludekey", false);

export const runtimeObjectof = new RuntimeName(objectFile, "objectof", false);
export const runtimeNoobject = new RuntimeName(objectFile, "noobject", false);
export const runtimeNewobject = new RuntimeName(objectFile, "newobject", false);
export const runtimeKnown = new RuntimeName(objectFile, "known", false);
export const runtimeViewobject = new RuntimeName(objectFile, "viewobject", false);
export const runtimeKnownview = new RuntimeName(objectFile, "knownview", false);
export const runtimeTakeobject = new RuntimeName(objectFile, "takeobject", false);
export const runtimeNofunction = new RuntimeName(objectFile, "nofunction", false);

export const runtimeCounted = new RuntimeName(sharedFile, "Counted", false);
export const runtimeShared = new RuntimeName(sharedFile, "Shared", false);
export const runtimeWeak = new RuntimeName(sharedFile, "Weak", false);
export const runtimeSharedvalue = new RuntimeName(sharedFile, "sharedvalue", false);
export const runtimeWeakof = new RuntimeName(sharedFile, "weakof", false);
export const runtimeUpgradeweak = new RuntimeName(sharedFile, "upgradeweak", false);
export const runtimeReleaseshared = new RuntimeName(sharedFile, "releaseshared", false);
export const runtimeStepshared = new RuntimeName(sharedFile, "stepshared", false);

export const runtimeFutexcall = new RuntimeName(mutexFile, "futexcall", false);
export const runtimeFutexwait = new RuntimeName(mutexFile, "futexwait", false);
export const runtimeFutexwake = new RuntimeName(mutexFile, "futexwake", false);
export const runtimeAttempts = new RuntimeName(mutexFile, "attempts", false);
export const runtimeCell = new RuntimeName(mutexFile, "cell", false);
export const runtimeMutex = new RuntimeName(mutexFile, "Mutex", false);
export const runtimeSleep = new RuntimeName(mutexFile, "sleep", false);
export const runtimeWake = new RuntimeName(mutexFile, "wake", false);
export const runtimeGuard = new RuntimeName(mutexFile, "Guard", false);
export const runtimeLockmutex = new RuntimeName(mutexFile, "lockmutex", true);

export const runtimeLoop = new RuntimeName(loopFile, "Loop", false);
export const runtimeState = new RuntimeName(loopFile, "state", false);

export const runtimePending = new RuntimeName(taskFile, "Pending", false);

export const runtimeKeep = new RuntimeName(frameFile, "Keep", false);
export const runtimeBase = new RuntimeName(frameFile, "Base", false);
export const runtimeStep = new RuntimeName(frameFile, "Step", false);
export const runtimeStepwaits = new RuntimeName(frameFile, "stepwaits", false);
export const runtimeStepitem = new RuntimeName(frameFile, "stepitem", false);
export const runtimeStepends = new RuntimeName(frameFile, "stepends", false);
export const runtimeStepped = new RuntimeName(frameFile, "Stepped", false);
export const runtimeSuspended = new RuntimeName(frameFile, "Suspended", false);
export const runtimeHeadat = new RuntimeName(frameFile, "headat", false);
export const runtimeMakeframe = new RuntimeName(frameFile, "makeframe", false);
export const runtimeClosed = new RuntimeName(frameFile, "closed", false);
export const runtimeBeginsequence = new RuntimeName(frameFile, "beginsequence", false);
export const runtimeRunframe = new RuntimeName(frameFile, "runframe", false);
export const runtimeCloseframe = new RuntimeName(frameFile, "closeframe", false);
export const runtimeWaits = new RuntimeName(frameFile, "waits", false);
export const runtimeAsks = new RuntimeName(frameFile, "asks", false);
export const runtimeReceived = new RuntimeName(frameFile, "received", false);
export const runtimeArrived = new RuntimeName(frameFile, "arrived", false);
export const runtimeTakeitem = new RuntimeName(frameFile, "takeitem", false);
export const runtimeTask = new RuntimeName(frameFile, "Task", false);
export const runtimeAsyncSequence = new RuntimeName(frameFile, "AsyncSequence", false);
export const runtimeNextitem = new RuntimeName(frameFile, "nextitem", false);
export const runtimeNextitemlooped = new RuntimeName(frameFile, "nextitemlooped", false);
export const runtimeEndsequence = new RuntimeName(frameFile, "endsequence", false);
export const runtimeEndsequencelooped = new RuntimeName(frameFile, "endsequencelooped", false);
export const runtimeAnswer = new RuntimeName(frameFile, "Answer", false);
export const runtimeAnswers = new RuntimeName(frameFile, "answers", true);
export const runtimeFinish = new RuntimeName(frameFile, "finish", true);

export const runtimeUnknown = new RuntimeName(unknownFile, "Unknown", false);
export const runtimeAbsentvalue = new RuntimeName(unknownFile, "absentvalue", false);
export const runtimeTruthvalue = new RuntimeName(unknownFile, "truthvalue", false);
export const runtimeTextvalue = new RuntimeName(unknownFile, "textvalue", false);
export const runtimeHandlevalue = new RuntimeName(unknownFile, "handlevalue", false);
export const runtimeNumbervalue = new RuntimeName(unknownFile, "numbervalue", false);
export const runtimeUnknowntext = new RuntimeName(unknownFile, "unknowntext", false);
export const runtimeUnknowntruth = new RuntimeName(unknownFile, "unknowntruth", false);
export const runtimeUnknownnumber = new RuntimeName(unknownFile, "unknownnumber", false);
export const runtimeExactly = new RuntimeName(unknownFile, "exactly", false);
export const runtimeExactfloat = new RuntimeName(unknownFile, "exactfloat", false);
export const runtimeUnknownabsent = new RuntimeName(unknownFile, "unknownabsent", false);

export const runtimeRegExp = new RuntimeName(patternFile, "RegExp", false);
export const runtimeLiteralpattern = new RuntimeName(patternFile, "literalpattern", false);
export const runtimeMatch = new RuntimeName(patternFile, "Match", false);
export const runtimeTestpattern = new RuntimeName(patternFile, "testpattern", false);
export const runtimeSearchpattern = new RuntimeName(patternFile, "searchpattern", false);
export const runtimeSearchfrom = new RuntimeName(patternFile, "searchfrom", true);
export const runtimeRewriting = new RuntimeName(patternFile, "Rewriting", false);
export const runtimeSwapfirst = new RuntimeName(patternFile, "swapfirst", false);
export const runtimeSwapevery = new RuntimeName(patternFile, "swapevery", false);
export const runtimeDividetext = new RuntimeName(patternFile, "dividetext", false);
export const runtimeMatchtext = new RuntimeName(patternFile, "matchtext", false);
export const runtimeMatchstart = new RuntimeName(patternFile, "matchstart", false);
export const runtimeMatchend = new RuntimeName(patternFile, "matchend", false);
export const runtimeGrouptext = new RuntimeName(patternFile, "grouptext", true);
export const runtimeGroupstart = new RuntimeName(patternFile, "groupstart", true);
export const runtimeGroupend = new RuntimeName(patternFile, "groupend", true);
export const runtimeNamedtext = new RuntimeName(patternFile, "namedtext", true);
export const runtimeNamedstart = new RuntimeName(patternFile, "namedstart", true);
export const runtimeNamedend = new RuntimeName(patternFile, "namedend", true);

export const runtimeCreatepattern = new RuntimeName(patternCreateFile, "createpattern", true);
export const runtimeMatches = new RuntimeName(patternMatchesFile, "Matches", false);
export const runtimeFindall = new RuntimeName(patternMatchesFile, "findall", false);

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
