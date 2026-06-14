/**
 * =====================================================
 * FILE: spell-correct.ts
 * PURPOSE: Lightweight dictionary-based spell correction — no external APIs
 * MODULE: Preprocessing
 * AUTHOR: Prince Jarvis
 * =====================================================
 *
 * Responsibilities:
 * - correctSpelling()  — fix common misspellings word-by-word
 * - Result includes original text, corrected text, and a diff list
 * - Preserves original meaning; does NOT rewrite sentences
 * - Logs corrections at DEBUG level (not shown in chat UI)
 *
 * Algorithm:
 * - Split input into tokens (words + surrounding punctuation)
 * - Look each lowercased word up in the misspelling dictionary
 * - Restore original capitalisation on corrected word
 * - Return corrected text + list of {original, corrected} pairs
 *
 * Last Updated: 2026-06-14
 * =====================================================
 */

// =====================================================
// Types
// =====================================================

export interface SpellCorrection {
  original: string;
  corrected: string;
}

export interface SpellCorrectResult {
  original: string;
  corrected: string;
  corrections: SpellCorrection[];
  wasModified: boolean;
}

// =====================================================
// Misspelling dictionary
// =====================================================

/** Common English misspellings → correct form. Keys are lowercase. */
const DICTIONARY: Readonly<Record<string, string>> = {
  // A
  abillity: "ability",
  aboute: "about",
  absense: "absence",
  accademic: "academic",
  acccess: "access",
  accomodate: "accommodate",
  accross: "across",
  acheive: "achieve",
  acheiving: "achieving",
  acording: "according",
  adress: "address",
  agian: "again",
  agressive: "aggressive",
  alogirthm: "algorithm",
  algoritm: "algorithm",
  algorithem: "algorithm",
  alot: "a lot",
  altough: "although",
  alwyas: "always",
  ambivelant: "ambivalent",
  analysise: "analysis",
  anser: "answer",
  aparent: "apparent",
  apparantly: "apparently",
  arguement: "argument",
  assistent: "assistant",
  asyncronous: "asynchronous",
  atribute: "attribute",
  // B
  basicly: "basically",
  becuase: "because",
  becouse: "because",
  beggining: "beginning",
  beleive: "believe",
  beutiful: "beautiful",
  // C
  calander: "calendar",
  cancelation: "cancellation",
  catagory: "category",
  charachter: "character",
  cheif: "chief",
  cleint: "client",
  codefull: "codeful",
  colection: "collection",
  comit: "commit",
  commision: "commission",
  commited: "committed",
  competance: "competence",
  completly: "completely",
  concious: "conscious",
  conection: "connection",
  convinient: "convenient",
  copyed: "copied",
  corect: "correct",
  corupt: "corrupt",
  curent: "current",
  currenly: "currently",
  // D
  databse: "database",
  deatils: "details",
  defenitely: "definitely",
  definately: "definitely",
  definitly: "definitely",
  depenency: "dependency",
  dependancy: "dependency",
  desciption: "description",
  diference: "difference",
  differance: "difference",
  diferent: "different",
  diffrent: "different",
  discription: "description",
  disapear: "disappear",
  doens: "doesn",
  doesnt: "doesn't",
  dont: "don't",
  downlod: "download",
  // E
  earse: "erase",
  elemnt: "element",
  enviroment: "environment",
  errror: "error",
  erorr: "error",
  exmaple: "example",
  excercise: "exercise",
  existance: "existence",
  experiance: "experience",
  explenation: "explanation",
  // F
  fasle: "false",
  feild: "field",
  fianlly: "finally",
  finaly: "finally",
  finsih: "finish",
  finetune: "fine-tune",
  foriegn: "foreign",
  formating: "formatting",
  freind: "friend",
  fullfil: "fulfill",
  funtion: "function",
  // G
  genaret: "generate",
  govenment: "government",
  gramar: "grammar",
  grammer: "grammar",
  grpah: "graph",
  guarentee: "guarantee",
  // H
  happend: "happened",
  hapen: "happen",
  haveing: "having",
  hieght: "height",
  // I
  idear: "idea",
  ignorence: "ignorance",
  imaginaion: "imagination",
  immedately: "immediately",
  implememntation: "implementation",
  implementaton: "implementation",
  importent: "important",
  imput: "input",
  incase: "in case",
  incude: "include",
  independant: "independent",
  indeterminent: "indeterminate",
  initailize: "initialize",
  insted: "instead",
  interfce: "interface",
  // J
  judgement: "judgment",
  // K
  knolwedge: "knowledge",
  knowlege: "knowledge",
  // L
  langauge: "language",
  langugage: "language",
  laucnh: "launch",
  leanr: "learn",
  lern: "learn",
  lenght: "length",
  libaray: "library",
  librery: "library",
  lisence: "license",
  // M
  managment: "management",
  memoery: "memory",
  mesage: "message",
  messge: "message",
  methode: "method",
  middlewear: "middleware",
  misspeling: "misspelling",
  mispelled: "misspelled",
  moduel: "module",
  // N
  naturaly: "naturally",
  necesary: "necessary",
  neccessary: "necessary",
  newword: "new word",
  // O
  occured: "occurred",
  occurance: "occurrence",
  ommit: "omit",
  opration: "operation",
  orgainze: "organize",
  // P
  paremeter: "parameter",
  paramater: "parameter",
  parmaeter: "parameter",
  pattenr: "pattern",
  performace: "performance",
  peristence: "persistence",
  persistance: "persistence",
  posible: "possible",
  prefomance: "performance",
  privelege: "privilege",
  priviledge: "privilege",
  probelm: "problem",
  programing: "programming",
  proprely: "properly",
  proprty: "property",
  // Q
  quesiton: "question",
  // R
  recieve: "receive",
  recieved: "received",
  reciveing: "receiving",
  recurse: "recurse",
  refactore: "refactor",
  registery: "registry",
  relavant: "relevant",
  relevent: "relevant",
  repsonse: "response",
  requirment: "requirement",
  resourse: "resource",
  retrun: "return",
  runnnig: "running",
  // S
  scatch: "scratch",
  sceario: "scenario",
  schdule: "schedule",
  scheule: "schedule",
  seach: "search",
  serach: "search",
  serialze: "serialize",
  servie: "service",
  setings: "settings",
  separtae: "separate",
  seperate: "separate",
  serivce: "service",
  sinc: "since",
  somthing: "something",
  sourc: "source",
  specifeid: "specified",
  speling: "spelling",
  statment: "statement",
  strign: "string",
  sturcture: "structure",
  successfull: "successful",
  sucess: "success",
  synax: "syntax",
  // T
  teh: "the",
  templte: "template",
  theoreticaly: "theoretically",
  thier: "their",
  tihng: "thing",
  timestmap: "timestamp",
  togther: "together",
  togheter: "together",
  tomorow: "tomorrow",
  transfering: "transferring",
  truely: "truly",
  typo: "typo",
  // U
  unambigous: "unambiguous",
  unecessary: "unnecessary",
  untill: "until",
  upadte: "update",
  upate: "update",
  usualy: "usually",
  utiliy: "utility",
  // V
  validaton: "validation",
  varaiable: "variable",
  variabel: "variable",
  variabls: "variables",
  verion: "version",
  // W
  waht: "what",
  wich: "which",
  whoch: "which",
  widht: "width",
  wierd: "weird",
  whould: "would",
  woudl: "would",
  writting: "writing",
  // Y
  youre: "you're",
  yoru: "your",
};

// =====================================================
// Capitalisation helpers
// =====================================================

function isUpperCase(s: string): boolean {
  return s === s.toUpperCase() && s !== s.toLowerCase();
}

function isTitleCase(s: string): boolean {
  return s.length > 0 && s[0] === s[0].toUpperCase() && s.slice(1) === s.slice(1).toLowerCase();
}

/**
 * Applies the same capitalisation pattern from `original` to `replacement`.
 */
function matchCase(original: string, replacement: string): string {
  if (isUpperCase(original)) return replacement.toUpperCase();
  if (isTitleCase(original)) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

// =====================================================
// Token splitter
// =====================================================

// Split on word boundaries while preserving surrounding punctuation/whitespace
const TOKEN_RE = /([a-zA-Z']+)|([^a-zA-Z']+)/g;

// =====================================================
// Public API
// =====================================================

/**
 * Corrects common spelling mistakes in the input text.
 * Does NOT call any external service.
 *
 * @param text - Raw user input
 * @returns Corrected text, original text, and list of changes
 */
export function correctSpelling(text: string): SpellCorrectResult {
  const corrections: SpellCorrection[] = [];
  let corrected = "";

  for (const match of text.matchAll(TOKEN_RE)) {
    const word = match[0];

    // Non-word tokens (spaces, punctuation, numbers) pass through unchanged
    if (!match[1]) {
      corrected += word;
      continue;
    }

    const lower = word.toLowerCase();
    const fix = DICTIONARY[lower];

    if (fix && fix !== lower) {
      const fixCased = matchCase(word, fix);
      corrections.push({ original: word, corrected: fixCased });
      corrected += fixCased;
    } else {
      corrected += word;
    }
  }

  return {
    original: text,
    corrected,
    corrections,
    wasModified: corrections.length > 0,
  };
}
