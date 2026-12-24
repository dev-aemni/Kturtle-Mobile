// Faithful TurtleScript Lexer, Parser, Syntax Highlighter & Async Interpreter

export type TokenType =
  | 'keyword'
  | 'command'
  | 'number'
  | 'string'
  | 'variable'
  | 'boolean'
  | 'comment'
  | 'operator'
  | 'punctuation'
  | 'identifier'
  | 'whitespace'
  | 'newline'
  | 'error'
  | 'eof';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  column: number;
  start: number;
  end: number;
}

export interface AstNode {
  kind: string;
  label: string;
  line: number;
  column: number;
  children?: AstNode[];
  [key: string]: unknown;
}

export interface VariableEntry {
  name: string;
  value: TurtleValue;
  type: 'number' | 'string' | 'boolean' | 'empty';
}

export interface FunctionEntry {
  name: string;
  params: string[];
  line: number;
}

export type TurtleValue = number | string | boolean | null;

export interface TurtleState {
  x: number;
  y: number;
  direction: number; // degrees, 0 = up (north), clockwise positive (exact KTurtle convention)
  penDown: boolean;
  penColor: [number, number, number];
  penWidth: number;
  canvasWidth: number;
  canvasHeight: number;
  canvasColor: [number, number, number];
  spriteVisible: boolean;
  fontSize: number;
}

export type DrawCommand =
  | { type: 'clear' }
  | { type: 'canvasColor'; r: number; g: number; b: number }
  | { type: 'canvasSize'; width: number; height: number }
  | {
      type: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: [number, number, number];
      width: number;
    }
  | {
      type: 'text';
      x: number;
      y: number;
      text: string;
      color: [number, number, number];
      fontSize: number;
      direction: number;
    }
  | {
      type: 'shape';
      shape: 'rectangle' | 'ellipse' | 'polygon' | 'triangle';
      x: number;
      y: number;
      direction: number;
      color: [number, number, number];
      width: number;
      args: number[];
    };

export type ExecutionSpeed =
  | 'full'
  | 'full-no-highlight'
  | 'slow'
  | 'slower'
  | 'slowest'
  | 'step';

export interface ImportResolution {
  ok: boolean;
  code?: string;
  filename?: string;
  path?: string;
  error?: string;
}

export interface RuntimeHooks {
  onStateChange: (state: TurtleState) => void;
  onDraw: (cmd: DrawCommand) => void;
  onInspectorUpdate: (vars: VariableEntry[], funcs: FunctionEntry[]) => void;
  onLineChange: (line: number | null) => void;
  onError: (msg: string, line: number, file?: string | null) => void;
  onMessage: (text: string) => Promise<void>;
  onAsk: (prompt: string) => Promise<string>;
  getSpeed: () => ExecutionSpeed;
  shouldAbort: () => boolean;
  waitIfPaused: (line: number) => Promise<void>;
  resolveImport?: (target: string, fromFile: string | null) => Promise<ImportResolution>;
}

const CONTROL_KEYWORDS = new Set([
  'if',
  'else',
  'while',
  'repeat',
  'for',
  'to',
  'step',
  'learn',
  'return',
  'break',
  'exit',
  'and',
  'or',
  'not',
]);

const BOOLEAN_LITERALS = new Set(['true', 'false']);

const COMMAND_ALIASES: Record<string, string> = {
  fw: 'forward',
  bw: 'backward',
  tl: 'turnleft',
  tr: 'turnright',
  dir: 'direction',
  gx: 'gox',
  gy: 'goy',
  pu: 'penup',
  pd: 'pendown',
  pw: 'penwidth',
  pc: 'pencolor',
  cs: 'canvassize',
  cc: 'canvascolor',
  ss: 'spriteshow',
  sh: 'spritehide',
};

const KNOWN_COMMANDS = new Set([
  'forward',
  'backward',
  'turnleft',
  'turnright',
  'direction',
  'getdirection',
  'center',
  'go',
  'gox',
  'goy',
  'getx',
  'gety',
  'penup',
  'pendown',
  'penwidth',
  'pencolor',
  'canvassize',
  'canvascolor',
  'clear',
  'reset',
  'spriteshow',
  'spritehide',
  'print',
  'fontsize',
  'round',
  'random',
  'mod',
  'sqrt',
  'exp',
  'pi',
  'sin',
  'cos',
  'tan',
  'arcsin',
  'arccos',
  'arctan',
  'wait',
  'message',
  'ask',
  'assert',
  'polygon',
  'ellipse',
  'rectangle',
  'triangle',
  'import',
  ...Object.keys(COMMAND_ALIASES),
]);

const ZERO_ARG_VALUE_FUNCS = new Set(['getx', 'gety', 'getdirection', 'pi']);

const ARITY_MAP: Record<string, number> = {
  forward: 1,
  backward: 1,
  turnleft: 1,
  turnright: 1,
  direction: 1,
  getdirection: 0,
  center: 0,
  go: 2,
  gox: 1,
  goy: 1,
  getx: 0,
  gety: 0,
  penup: 0,
  pendown: 0,
  penwidth: 1,
  pencolor: 3,
  canvassize: 2,
  canvascolor: 3,
  clear: 0,
  reset: 0,
  spriteshow: 0,
  spritehide: 0,
  print: 1,
  fontsize: 1,
  round: 1,
  random: 2,
  mod: 2,
  sqrt: 1,
  exp: 1,
  pi: 0,
  sin: 1,
  cos: 1,
  tan: 1,
  arcsin: 1,
  arccos: 1,
  arctan: 1,
  wait: 1,
  message: 1,
  ask: 1,
  assert: 1,
  polygon: 4,
  ellipse: 2,
  rectangle: 2,
  triangle: 4,
  import: 1,
};

export function createInitialTurtleState(): TurtleState {
  return {
    x: 200,
    y: 200,
    direction: 0,
    penDown: true,
    penColor: [0, 0, 0],
    penWidth: 1,
    canvasWidth: 400,
    canvasHeight: 400,
    canvasColor: [255, 255, 255],
    spriteVisible: true,
    fontSize: 14,
  };
}

export function tokenize(code: string, includeWhitespace = false): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let column = 1;
  const len = code.length;

  const push = (
    type: TokenType,
    value: string,
    startLine: number,
    startCol: number,
    start: number,
    end: number
  ) => {
    if (!includeWhitespace && type === 'whitespace') return;
    tokens.push({ type, value, line: startLine, column: startCol, start, end });
  };

  while (i < len) {
    const ch = code[i];
    const start = i;
    const startLine = line;
    const startCol = column;

    if (ch === '\r') {
      if (code[i + 1] === '\n') {
        i += 2;
      } else {
        i += 1;
      }
      push('newline', '\n', startLine, startCol, start, i);
      line += 1;
      column = 1;
      continue;
    }

    if (ch === '\n') {
      i += 1;
      push('newline', '\n', startLine, startCol, start, i);
      line += 1;
      column = 1;
      continue;
    }

    if (ch === '\u200B' || ch === '\u200C' || ch === '\u200D' || ch === '\uFEFF') {
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\u00A0') {
      while (i < len && (code[i] === ' ' || code[i] === '\t' || code[i] === '\u00A0')) {
        i += 1;
        column += 1;
      }
      push('whitespace', code.slice(start, i), startLine, startCol, start, i);
      continue;
    }

    // Comment
    if (ch === '#') {
      while (i < len && code[i] !== '\n' && code[i] !== '\r') {
        i += 1;
        column += 1;
      }
      if (includeWhitespace) {
        push('comment', code.slice(start, i), startLine, startCol, start, i);
      }
      continue;
    }

    // String (unclosed quote stops at end of line and flags an 'error' token)
    if (ch === '"') {
      i += 1;
      column += 1;
      let str = '';
      let closed = false;
      while (i < len && code[i] !== '\n' && code[i] !== '\r') {
        if (code[i] === '"') {
          closed = true;
          i += 1;
          column += 1;
          break;
        }
        if (code[i] === '\\' && i + 1 < len && code[i + 1] !== '\n' && code[i + 1] !== '\r') {
          const next = code[i + 1];
          if (next === 'n') str += '\n';
          else if (next === 't') str += '\t';
          else str += next;
          i += 2;
          column += 2;
        } else {
          str += code[i];
          i += 1;
          column += 1;
        }
      }
      if (!closed) {
        push('error', includeWhitespace ? code.slice(start, i) : code.slice(start, i), startLine, startCol, start, i);
      } else {
        push('string', includeWhitespace ? code.slice(start, i) : str, startLine, startCol, start, i);
      }
      continue;
    }

    // Variable $name
    if (ch === '$') {
      i += 1;
      column += 1;
      while (i < len && /[a-zA-Z0-9_]/.test(code[i])) {
        i += 1;
        column += 1;
      }
      const varTok = code.slice(start, i);
      if (varTok.length === 1) {
        push('error', '$', startLine, startCol, start, i);
      } else {
        push('variable', varTok, startLine, startCol, start, i);
      }
      continue;
    }

    // Number
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] || ''))) {
      let hasDot = ch === '.';
      let badNum = false;
      i += 1;
      column += 1;
      while (i < len && (/[0-9]/.test(code[i]) || code[i] === '.')) {
        if (code[i] === '.') {
          if (hasDot) badNum = true;
          hasDot = true;
        }
        i += 1;
        column += 1;
      }
      push(badNum ? 'error' : 'number', code.slice(start, i), startLine, startCol, start, i);
      continue;
    }

    // Multi-char operators
    const two = code.slice(i, i + 2);
    if (two === '==' || two === '!=' || two === '<=' || two === '>=' || two === '**') {
      i += 2;
      column += 2;
      push('operator', two === '**' ? '^' : two, startLine, startCol, start, i);
      continue;
    }

    if ('+-*/^=<>'.includes(ch)) {
      i += 1;
      column += 1;
      push('operator', ch, startLine, startCol, start, i);
      continue;
    }

    if ('{}(),;'.includes(ch)) {
      i += 1;
      column += 1;
      push('punctuation', ch, startLine, startCol, start, i);
      continue;
    }

    // Word / identifier / keyword / command
    if (/[a-zA-Z_]/.test(ch)) {
      while (i < len && /[a-zA-Z0-9_]/.test(code[i])) {
        i += 1;
        column += 1;
      }
      const raw = code.slice(start, i);
      const lower = raw.toLowerCase();
      let type: TokenType = 'identifier';
      if (CONTROL_KEYWORDS.has(lower)) {
        type = 'keyword';
      } else if (BOOLEAN_LITERALS.has(lower)) {
        type = 'boolean';
      } else if (KNOWN_COMMANDS.has(lower)) {
        type = 'command';
      }
      push(type, raw, startLine, startCol, start, i);
      continue;
    }

    // Unknown/invalid character
    i += 1;
    column += 1;
    push('error', ch, startLine, startCol, start, i);
  }

  if (!includeWhitespace) {
    tokens.push({ type: 'eof', value: '', line, column, start: i, end: i });
  }
  return tokens;
}

class ParseError extends Error {
  line: number;
  file?: string | null;
  constructor(msg: string, line: number, file?: string | null) {
    super(msg);
    this.line = line;
    this.file = file;
  }
}

class RuntimeError extends Error {
  line: number;
  file?: string | null;
  constructor(msg: string, line: number, file?: string | null) {
    super(msg);
    this.line = line;
    this.file = file;
  }
}

class ControlSignal {
  kind: 'return' | 'break' | 'exit';
  value: TurtleValue;
  constructor(kind: 'return' | 'break' | 'exit', value: TurtleValue = null) {
    this.kind = kind;
    this.value = value;
  }
}

class Parser {
  private tokens: Token[];
  private pos = 0;
  private learnedFunctions = new Map<string, number>();

  constructor(tokens: Token[], externalArities?: ReadonlyMap<string, number>) {
    this.tokens = tokens;
    if (externalArities) {
      externalArities.forEach((arity, name) => {
        this.learnedFunctions.set(name.toLowerCase(), arity);
      });
    }
    // First pass: collect learned function names and arity so calls work before or after definition
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type === 'keyword' && tokens[i].value.toLowerCase() === 'learn') {
        const nameTok = tokens[i + 1];
        if (nameTok && (nameTok.type === 'identifier' || nameTok.type === 'command')) {
          let params = 0;
          let j = i + 2;
          while (
            j < tokens.length &&
            tokens[j].type !== 'newline' &&
            !(tokens[j].type === 'punctuation' && tokens[j].value === '{')
          ) {
            if (tokens[j].type === 'variable') params++;
            j++;
          }
          this.learnedFunctions.set(nameTok.value.toLowerCase(), params);
        }
      }
    }
  }

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] || this.tokens[this.tokens.length - 1];
  }

  private next(): Token {
    const t = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return t;
  }

  private skipNewlines(): void {
    while (this.peek().type === 'newline' || (this.peek().type === 'punctuation' && this.peek().value === ';')) {
      this.next();
    }
  }

  parse(): AstNode {
    const body: AstNode[] = [];
    this.skipNewlines();
    while (this.peek().type !== 'eof') {
      body.push(this.parseStatement());
      this.skipNewlines();
    }
    return { kind: 'Program', label: 'Program', line: 1, column: 1, children: body };
  }

  private parseBlock(): AstNode[] {
    this.skipNewlines();
    const open = this.peek();
    if (open.type !== 'punctuation' || open.value !== '{') {
      throw new ParseError(`Expected '{' before block`, open.line);
    }
    this.next();
    const stmts: AstNode[] = [];
    this.skipNewlines();
    while (this.peek().type !== 'eof' && !(this.peek().type === 'punctuation' && this.peek().value === '}')) {
      stmts.push(this.parseStatement());
      this.skipNewlines();
    }
    const close = this.peek();
    if (close.type !== 'punctuation' || close.value !== '}') {
      throw new ParseError(`Unclosed '{' opened at line ${open.line} (missing '}')`, open.line);
    }
    this.next();
    return stmts;
  }

  private isEndOfExpr(tok: Token): boolean {
    return (
      tok.type === 'eof' ||
      tok.type === 'newline' ||
      (tok.type === 'punctuation' && (tok.value === '}' || tok.value === ';' || tok.value === '{'))
    );
  }

  private describeToken(tok: Token): string {
    if (tok.type === 'eof') return 'end of file';
    if (tok.type === 'newline') return 'end of line';
    return `'${tok.value}'`;
  }

  private parseStatement(): AstNode {
    const tok = this.peek();

    if (tok.type === 'error') {
      if (tok.value.startsWith('"')) {
        throw new ParseError(`Unclosed string: missing closing '"'`, tok.line);
      }
      if (tok.value === '$') {
        throw new ParseError(`Missing variable name after '$'`, tok.line);
      }
      if (/^[0-9.]+$/.test(tok.value)) {
        throw new ParseError(`Invalid number '${tok.value}'`, tok.line);
      }
      throw new ParseError(`Unexpected character '${tok.value}'`, tok.line);
    }

    if (tok.type === 'punctuation' && (tok.value === '}' || tok.value === ')')) {
      const pair = tok.value === '}' ? '{' : '(';
      throw new ParseError(`Unexpected '${tok.value}' with no matching '${pair}'`, tok.line);
    }

    if (tok.type === 'keyword') {
      const kw = tok.value.toLowerCase();
      if (kw === 'repeat') return this.parseRepeat();
      if (kw === 'while') return this.parseWhile();
      if (kw === 'if') return this.parseIf();
      if (kw === 'for') return this.parseFor();
      if (kw === 'learn') return this.parseLearn();
      if (kw === 'return') return this.parseReturn();
      if (kw === 'break') {
        this.next();
        return { kind: 'Break', label: 'break', line: tok.line, column: tok.column };
      }
      if (kw === 'exit') {
        this.next();
        return { kind: 'Exit', label: 'exit', line: tok.line, column: tok.column };
      }
      if (kw === 'else') {
        throw new ParseError(`'else' without a matching 'if'`, tok.line);
      }
    }

    if (tok.type === 'variable') {
      const nextTok = this.peek(1);
      if (nextTok.type === 'operator' && nextTok.value === '=') {
        this.next();
        this.next();
        if (this.isEndOfExpr(this.peek())) {
          throw new ParseError(`Missing value after '=' for variable '${tok.value}'`, tok.line);
        }
        const expr = this.parseExpression();
        return {
          kind: 'Assign',
          label: `${tok.value} = ...`,
          name: tok.value,
          line: tok.line,
          column: tok.column,
          children: [expr],
        };
      }
    }

    if (tok.type === 'command' || tok.type === 'identifier') {
      return this.parseCall(true);
    }

    const expr = this.parseExpression();
    return expr;
  }

  private parseRepeat(): AstNode {
    const tok = this.next();
    if (this.isEndOfExpr(this.peek())) {
      throw new ParseError(`Missing repeat count after 'repeat'`, tok.line);
    }
    const count = this.parseExpression();
    const body = this.parseBlock();
    return {
      kind: 'Repeat',
      label: 'repeat',
      line: tok.line,
      column: tok.column,
      count,
      children: [count, ...body],
    };
  }

  private parseWhile(): AstNode {
    const tok = this.next();
    if (this.isEndOfExpr(this.peek())) {
      throw new ParseError(`Missing condition after 'while'`, tok.line);
    }
    const cond = this.parseExpression();
    const body = this.parseBlock();
    return {
      kind: 'While',
      label: 'while',
      line: tok.line,
      column: tok.column,
      condition: cond,
      body,
      children: [cond, ...body],
    };
  }

  private parseIf(): AstNode {
    const tok = this.next();
    if (this.isEndOfExpr(this.peek())) {
      throw new ParseError(`Missing condition after 'if'`, tok.line);
    }
    const cond = this.parseExpression();
    const thenBody = this.parseBlock();
    let elseBody: AstNode[] = [];
    this.skipNewlines();
    if (this.peek().type === 'keyword' && this.peek().value.toLowerCase() === 'else') {
      this.next();
      this.skipNewlines();
      if (this.peek().type === 'keyword' && this.peek().value.toLowerCase() === 'if') {
        elseBody = [this.parseIf()];
      } else {
        elseBody = this.parseBlock();
      }
    }
    return {
      kind: 'If',
      label: 'if',
      line: tok.line,
      column: tok.column,
      condition: cond,
      thenBody,
      elseBody,
      children: [cond, ...thenBody, ...elseBody],
    };
  }

  private parseFor(): AstNode {
    const tok = this.next();
    const varTok = this.next();
    if (varTok.type !== 'variable') {
      throw new ParseError(`Expected variable name after 'for'`, varTok.line);
    }
    const eq = this.next();
    if (eq.type !== 'operator' || eq.value !== '=') {
      throw new ParseError(`Expected '=' in 'for' loop`, eq.line);
    }
    const startExpr = this.parseExpression();
    const toTok = this.next();
    if (toTok.type !== 'keyword' || toTok.value.toLowerCase() !== 'to') {
      throw new ParseError(`Expected 'to' in 'for' loop`, toTok.line);
    }
    const endExpr = this.parseExpression();
    let stepExpr: AstNode | null = null;
    if (this.peek().type === 'keyword' && this.peek().value.toLowerCase() === 'step') {
      this.next();
      stepExpr = this.parseExpression();
    }
    const body = this.parseBlock();
    return {
      kind: 'For',
      label: `for ${varTok.value}`,
      line: tok.line,
      column: tok.column,
      varName: varTok.value,
      startExpr,
      endExpr,
      stepExpr,
      body,
      children: [startExpr, endExpr, ...(stepExpr ? [stepExpr] : []), ...body],
    };
  }

  private parseLearn(): AstNode {
    const tok = this.next();
    const nameTok = this.next();
    if (nameTok.type !== 'identifier' && nameTok.type !== 'command') {
      throw new ParseError(`Expected function name after 'learn'`, nameTok.line);
    }
    const params: string[] = [];
    while (this.peek().type === 'variable') {
      params.push(this.next().value);
      if (this.peek().type === 'punctuation' && this.peek().value === ',') {
        this.next();
      }
    }
    this.learnedFunctions.set(nameTok.value.toLowerCase(), params.length);
    const body = this.parseBlock();
    return {
      kind: 'Learn',
      label: `learn ${nameTok.value}(${params.join(', ')})`,
      line: tok.line,
      column: tok.column,
      name: nameTok.value,
      params,
      body,
      children: body,
    };
  }

  private parseReturn(): AstNode {
    const tok = this.next();
    const next = this.peek();
    let expr: AstNode | null = null;
    if (
      next.type !== 'newline' &&
      next.type !== 'eof' &&
      !(next.type === 'punctuation' && (next.value === '}' || next.value === ';'))
    ) {
      expr = this.parseExpression();
    }
    return {
      kind: 'Return',
      label: 'return',
      line: tok.line,
      column: tok.column,
      expr,
      children: expr ? [expr] : [],
    };
  }

  private getExpectedArity(rawName: string): number | undefined {
    const lower = rawName.toLowerCase();
    const canonical = COMMAND_ALIASES[lower] || lower;
    if (canonical in ARITY_MAP) return ARITY_MAP[canonical];
    if (this.learnedFunctions.has(lower)) return this.learnedFunctions.get(lower);
    return undefined;
  }

  private canStartArg(tok: Token): boolean {
    if (tok.type === 'eof' || tok.type === 'newline') return false;
    if (tok.type === 'punctuation') {
      return tok.value === '(';
    }
    if (tok.type === 'operator') {
      return tok.value === '-' || tok.value === '+';
    }
    if (tok.type === 'keyword') {
      return tok.value.toLowerCase() === 'not';
    }
    return true;
  }

  private shouldParseWrappedArgs(expected: number | undefined): boolean {
    if (this.peek().type !== 'punctuation' || this.peek().value !== '(') return false;
    return this.isWrappedParenCall(this.pos, expected, 0);
  }

  private isWrappedParenCall(openIdx: number, expected: number | undefined, recDepth: number): boolean {
    if (recDepth > 16) return false;
    const openTok = this.tokens[openIdx];
    if (!openTok || openTok.type !== 'punctuation' || openTok.value !== '(') return false;
    if (expected === undefined || expected <= 1) return true;

    let innerCommasLeft = 0;
    const innerTok = this.tokens[openIdx + 1];
    const afterInnerTok = this.tokens[openIdx + 2];
    if (innerTok && (innerTok.type === 'identifier' || innerTok.type === 'command')) {
      const innerExpected = this.getExpectedArity(innerTok.value.toLowerCase());
      if (innerExpected !== undefined && innerExpected >= 2) {
        const innerIsWrapped =
          afterInnerTok?.type === 'punctuation' &&
          afterInnerTok.value === '(' &&
          this.isWrappedParenCall(openIdx + 2, innerExpected, recDepth + 1);
        if (!innerIsWrapped) {
          innerCommasLeft = innerExpected - 1;
        }
      }
    }

    let depth = 0;
    let hasTopLevelComma = false;
    let isEmpty = false;
    for (let i = openIdx; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      if (t.type === 'punctuation' && t.value === '(') {
        depth++;
        if (i === openIdx && this.tokens[i + 1]?.type === 'punctuation' && this.tokens[i + 1].value === ')') {
          isEmpty = true;
          break;
        }
      } else if (t.type === 'punctuation' && t.value === ')') {
        depth--;
        if (depth === 0) break;
      } else if (depth === 1 && t.type === 'punctuation' && t.value === ',') {
        if (innerCommasLeft > 0) {
          innerCommasLeft--;
        } else {
          hasTopLevelComma = true;
          break;
        }
      } else if (t.type === 'eof') {
        break;
      }
    }

    return isEmpty || hasTopLevelComma;
  }

  private parseCall(isStatement: boolean): AstNode {
    const nameTok = this.next();
    const lower = nameTok.value.toLowerCase();
    const canonical = COMMAND_ALIASES[lower] || lower;
    const expected = this.getExpectedArity(lower);
    const args: AstNode[] = [];

    if (!isStatement && this.shouldParseWrappedArgs(expected)) {
      // Allow optional parenthesized call in expression position (e.g. mod(a, b) or sin(x))
      const openParen = this.next();
      if (!(this.peek().type === 'punctuation' && this.peek().value === ')')) {
        args.push(this.parseExpression());
        while (this.peek().type === 'punctuation' && this.peek().value === ',') {
          this.next();
          if (this.peek().type === 'punctuation' && this.peek().value === ')') {
            throw new ParseError(`Missing argument after ',' in '${nameTok.value}'`, this.peek().line);
          }
          args.push(this.parseExpression());
        }
      }
      if (this.peek().type === 'punctuation' && this.peek().value === ')') {
        this.next();
      } else {
        throw new ParseError(`Unclosed '(' opened at line ${openParen.line} (missing ')')`, openParen.line);
      }
    } else if (expected !== undefined) {
      for (let i = 0; i < expected; i++) {
        if (!this.canStartArg(this.peek())) break;
        args.push(this.parseExpression());
        if (i < expected - 1 && this.peek().type === 'punctuation' && this.peek().value === ',') {
          this.next();
        } else {
          break;
        }
      }
    } else if (isStatement) {
      while (this.canStartArg(this.peek())) {
        args.push(this.parseExpression());
        if (this.peek().type === 'punctuation' && this.peek().value === ',') {
          this.next();
        } else {
          break;
        }
      }
    } else if (!KNOWN_COMMANDS.has(lower) && !this.learnedFunctions.has(lower)) {
      const nextTok = this.peek();
      if (
        this.canStartArg(nextTok) &&
        !(nextTok.type === 'operator' && (nextTok.value === '+' || nextTok.value === '-'))
      ) {
        const suggestion = findClosestCommand(lower);
        const hint = suggestion ? `. Did you mean '${suggestion}'?` : '';
        throw new ParseError(`Unknown command '${nameTok.value}'${hint}`, nameTok.line);
      }
    }

    return {
      kind: 'Call',
      label: canonical,
      line: nameTok.line,
      column: nameTok.column,
      name: lower,
      canonical,
      args,
      children: args,
    };
  }

  private parseExpression(): AstNode {
    return this.parseOr();
  }

  private parseOr(): AstNode {
    let left = this.parseAnd();
    while (this.peek().type === 'keyword' && this.peek().value.toLowerCase() === 'or') {
      const op = this.next();
      const right = this.parseAnd();
      left = {
        kind: 'Binary',
        label: 'or',
        op: 'or',
        line: op.line,
        column: op.column,
        left,
        right,
        children: [left, right],
      };
    }
    return left;
  }

  private parseAnd(): AstNode {
    let left = this.parseNot();
    while (this.peek().type === 'keyword' && this.peek().value.toLowerCase() === 'and') {
      const op = this.next();
      const right = this.parseNot();
      left = {
        kind: 'Binary',
        label: 'and',
        op: 'and',
        line: op.line,
        column: op.column,
        left,
        right,
        children: [left, right],
      };
    }
    return left;
  }

  private parseNot(): AstNode {
    if (this.peek().type === 'keyword' && this.peek().value.toLowerCase() === 'not') {
      const op = this.next();
      const operand = this.parseNot();
      return {
        kind: 'Unary',
        label: 'not',
        op: 'not',
        line: op.line,
        column: op.column,
        operand,
        children: [operand],
      };
    }
    return this.parseComparison();
  }

  private parseComparison(): AstNode {
    let left = this.parseAddSub();
    while (
      this.peek().type === 'operator' &&
      ['==', '!=', '<', '>', '<=', '>='].includes(this.peek().value)
    ) {
      const op = this.next();
      const right = this.parseAddSub();
      left = {
        kind: 'Binary',
        label: op.value,
        op: op.value,
        line: op.line,
        column: op.column,
        left,
        right,
        children: [left, right],
      };
    }
    return left;
  }

  private parseAddSub(): AstNode {
    let left = this.parseMulDiv();
    while (this.peek().type === 'operator' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next();
      const right = this.parseMulDiv();
      left = {
        kind: 'Binary',
        label: op.value,
        op: op.value,
        line: op.line,
        column: op.column,
        left,
        right,
        children: [left, right],
      };
    }
    return left;
  }

  private parseMulDiv(): AstNode {
    let left = this.parsePower();
    while (this.peek().type === 'operator' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.next();
      const right = this.parsePower();
      left = {
        kind: 'Binary',
        label: op.value,
        op: op.value,
        line: op.line,
        column: op.column,
        left,
        right,
        children: [left, right],
      };
    }
    return left;
  }

  private parsePower(): AstNode {
    let left = this.parseUnary();
    if (this.peek().type === 'operator' && this.peek().value === '^') {
      const op = this.next();
      const right = this.parsePower();
      left = {
        kind: 'Binary',
        label: '^',
        op: '^',
        line: op.line,
        column: op.column,
        left,
        right,
        children: [left, right],
      };
    }
    return left;
  }

  private parseUnary(): AstNode {
    if (this.peek().type === 'operator' && (this.peek().value === '-' || this.peek().value === '+')) {
      const op = this.next();
      const operand = this.parseUnary();
      return {
        kind: 'Unary',
        label: op.value,
        op: op.value,
        line: op.line,
        column: op.column,
        operand,
        children: [operand],
      };
    }
    return this.parsePrimary();
  }

  private parsePrimary(): AstNode {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.next();
      return {
        kind: 'Number',
        label: tok.value,
        value: parseFloat(tok.value),
        line: tok.line,
        column: tok.column,
      };
    }

    if (tok.type === 'string') {
      this.next();
      return {
        kind: 'String',
        label: `"${tok.value}"`,
        value: tok.value,
        line: tok.line,
        column: tok.column,
      };
    }

    if (tok.type === 'boolean') {
      this.next();
      return {
        kind: 'Boolean',
        label: tok.value.toLowerCase(),
        value: tok.value.toLowerCase() === 'true',
        line: tok.line,
        column: tok.column,
      };
    }

    if (tok.type === 'variable') {
      this.next();
      return {
        kind: 'Variable',
        label: tok.value,
        name: tok.value,
        line: tok.line,
        column: tok.column,
      };
    }

    if (tok.type === 'error') {
      if (tok.value.startsWith('"')) {
        throw new ParseError(`Unclosed string: missing closing '"'`, tok.line);
      }
      if (tok.value === '$') {
        throw new ParseError(`Missing variable name after '$'`, tok.line);
      }
      if (/^[0-9.]+$/.test(tok.value)) {
        throw new ParseError(`Invalid number '${tok.value}'`, tok.line);
      }
      throw new ParseError(`Unexpected character '${tok.value}'`, tok.line);
    }

    if (tok.type === 'punctuation' && tok.value === '(') {
      this.next();
      if (this.peek().type === 'punctuation' && this.peek().value === ')') {
        throw new ParseError(`Empty parentheses '()' — expected a value inside`, tok.line);
      }
      const expr = this.parseExpression();
      if (this.peek().type === 'punctuation' && this.peek().value === ')') {
        this.next();
      } else {
        throw new ParseError(`Unclosed '(' opened at line ${tok.line} (missing ')')`, tok.line);
      }
      return expr;
    }

    if (tok.type === 'command' || tok.type === 'identifier') {
      const lower = tok.value.toLowerCase();
      if (ZERO_ARG_VALUE_FUNCS.has(lower)) {
        this.next();
        return {
          kind: 'Call',
          label: lower,
          line: tok.line,
          column: tok.column,
          name: lower,
          canonical: lower,
          args: [],
          children: [],
        };
      }
      return this.parseCall(false);
    }

    if (tok.type === 'newline' || tok.type === 'eof') {
      const prev = this.peek(-1);
      if (prev && (prev.type === 'operator' || (prev.type === 'keyword' && ['and', 'or', 'not'].includes(prev.value.toLowerCase())))) {
        throw new ParseError(`Missing value after '${prev.value}'`, prev.line);
      }
      throw new ParseError(`Unexpected ${this.describeToken(tok)}`, prev?.line || tok.line);
    }
    throw new ParseError(`Unexpected token ${this.describeToken(tok)}`, tok.line);
  }
}

function findClosestCommand(input: string): string | null {
  const target = input.toLowerCase();
  if (target.length < 2) return null;
  let best: string | null = null;
  let bestDist = 3;
  KNOWN_COMMANDS.forEach((cmd) => {
    if (Math.abs(cmd.length - target.length) > 2) return;
    const m = target.length;
    const n = cmd.length;
    const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      let prev = dp[0];
      dp[0] = i;
      for (let j = 1; j <= n; j++) {
        const tmp = dp[j];
        const cost = target[i - 1] === cmd[j - 1] ? 0 : 1;
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
        prev = tmp;
      }
    }
    if (dp[n] < bestDist) {
      bestDist = dp[n];
      best = cmd;
    }
  });
  return best;
}

export function parseTurtleScript(
  code: string,
  file?: string | null,
  externalArities?: ReadonlyMap<string, number>
): { ast: AstNode | null; error: string | null; errorLine: number | null; errorFile?: string | null } {
  try {
    const tokens = tokenize(code, false);
    const badTok = tokens.find((t) => t.type === 'error');
    if (badTok) {
      if (badTok.value.startsWith('"')) {
        return {
          ast: null,
          error: `Unclosed string: missing closing '"'`,
          errorLine: badTok.line,
          errorFile: file ?? null,
        };
      }
      if (badTok.value === '$') {
        return {
          ast: null,
          error: `Missing variable name after '$'`,
          errorLine: badTok.line,
          errorFile: file ?? null,
        };
      }
      if (/^[0-9.]+$/.test(badTok.value)) {
        return {
          ast: null,
          error: `Invalid number '${badTok.value}'`,
          errorLine: badTok.line,
          errorFile: file ?? null,
        };
      }
      return {
        ast: null,
        error: `Unexpected character '${badTok.value}'`,
        errorLine: badTok.line,
        errorFile: file ?? null,
      };
    }
    const parser = new Parser(tokens, externalArities);
    const ast = parser.parse();
    return { ast, error: null, errorLine: null, errorFile: file ?? null };
  } catch (err) {
    if (err instanceof ParseError) {
      return { ast: null, error: err.message, errorLine: err.line, errorFile: err.file ?? file ?? null };
    }
    return { ast: null, error: String(err), errorLine: 1, errorFile: file ?? null };
  }
}

function evalSafeMathExpression(raw: string): number | null {
  const normalized = raw.replace(/\*\*/g, '^');
  if (!/^[+\-*/^%().\s\d]+$/.test(normalized)) return null;
  if (!/\d/.test(normalized) || !/[+\-*/^%]/.test(normalized)) return null;
  // Leave ISO-style dates (e.g. 2026-12-23) untouched as plain strings
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized.trim())) return null;

  let pos = 0;
  const skipWs = () => {
    while (pos < normalized.length && /\s/.test(normalized[pos])) pos++;
  };

  const parsePrimary = (): number | null => {
    skipWs();
    if (pos >= normalized.length) return null;
    if (normalized[pos] === '(') {
      pos++;
      const inner = parseExpr();
      skipWs();
      if (inner === null || normalized[pos] !== ')') return null;
      pos++;
      return inner;
    }
    const rest = normalized.slice(pos);
    const numMatch = rest.match(/^(?:\d+\.?\d*|\.\d+)/);
    if (!numMatch) return null;
    pos += numMatch[0].length;
    const val = Number(numMatch[0]);
    return Number.isFinite(val) ? val : null;
  };

  const parseUnary = (): number | null => {
    skipWs();
    if (normalized[pos] === '+') {
      pos++;
      return parseUnary();
    }
    if (normalized[pos] === '-') {
      pos++;
      const v = parseUnary();
      return v === null ? null : -v;
    }
    return parsePrimary();
  };

  const parsePower = (): number | null => {
    const base = parseUnary();
    if (base === null) return null;
    skipWs();
    if (normalized[pos] === '^') {
      pos++;
      const exp = parsePower();
      if (exp === null) return null;
      const res = Math.pow(base, exp);
      return Number.isFinite(res) ? res : null;
    }
    return base;
  };

  const parseTerm = (): number | null => {
    let left = parsePower();
    if (left === null) return null;
    while (true) {
      skipWs();
      const ch = normalized[pos];
      if (ch !== '*' && ch !== '/' && ch !== '%') break;
      pos++;
      const right = parsePower();
      if (right === null) return null;
      if (ch === '*') left = left * right;
      else if (ch === '/') {
        if (right === 0) return null;
        left = left / right;
      } else {
        if (right === 0) return null;
        left = left % right;
      }
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const parseExpr = (): number | null => {
    let left = parseTerm();
    if (left === null) return null;
    while (true) {
      skipWs();
      const ch = normalized[pos];
      if (ch !== '+' && ch !== '-') break;
      pos++;
      const right = parseTerm();
      if (right === null) return null;
      left = ch === '+' ? left + right : left - right;
      if (!Number.isFinite(left)) return null;
    }
    return left;
  };

  const result = parseExpr();
  skipWs();
  if (result === null || pos !== normalized.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function parseAskInput(raw: string): TurtleValue {
  if (raw === null || raw === undefined) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Plain numeric literal (integer, decimal, or scientific notation)
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    if (Number.isFinite(n)) return n;
  }

  // Safe pure math expression (e.g. 150*150, (10+5)*2, 2^8)
  const evaluated = evalSafeMathExpression(trimmed);
  if (evaluated !== null) return evaluated;

  return raw;
}

function parseStrictNumericString(s: string): number | null {
  const trimmed = s.trim();
  if (!trimmed) return 0;
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function toNum(v: TurtleValue): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = parseStrictNumericString(v);
    return n !== null ? n : 0;
  }
  return 0;
}

function toNumStrict(v: TurtleValue, line: number): number {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) {
      throw new RuntimeError(`Math result overflowed (not a finite number)`, line);
    }
    return v;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = parseStrictNumericString(v);
    if (n === null) {
      throw new RuntimeError(`Cannot use "${v}" as a number`, line);
    }
    return n;
  }
  return 0;
}

function toBool(v: TurtleValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return v.length > 0 && v.toLowerCase() !== 'false' && v !== '0';
  return false;
}

function toStr(v: TurtleValue): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6)));
  return String(v);
}

function valueType(v: TurtleValue): VariableEntry['type'] {
  if (typeof v === 'number') return 'number';
  if (typeof v === 'string') return 'string';
  if (typeof v === 'boolean') return 'boolean';
  return 'empty';
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TurtleInterpreter {
  public state: TurtleState = createInitialTurtleState();
  private globals = new Map<string, TurtleValue>();
  private scopes: Map<string, TurtleValue>[] = [];
  private functions = new Map<
    string,
    { params: string[]; body: AstNode[]; line: number; displayName: string; file?: string | null }
  >();
  private hooks: RuntimeHooks;
  private stepCount = 0;
  private importedFiles = new Set<string>();
  private preScannedArities = new Map<string, number>();
  private activeFile: string | null = null;
  private mainFile: string | null = null;
  private importDepth = 0;

  constructor(hooks: RuntimeHooks) {
    this.hooks = hooks;
  }

  public resetWorld(): void {
    this.state = createInitialTurtleState();
    this.globals.clear();
    this.scopes = [];
    this.functions.clear();
    this.importedFiles.clear();
    this.activeFile = null;
    this.mainFile = null;
    this.importDepth = 0;
    this.hooks.onDraw({ type: 'canvasSize', width: 400, height: 400 });
    this.hooks.onDraw({ type: 'canvasColor', r: 255, g: 255, b: 255 });
    this.hooks.onDraw({ type: 'clear' });
    this.hooks.onStateChange({ ...this.state });
    this.emitInspector();
  }

  private getVar(name: string, line: number): TurtleValue {
    const key = name.toLowerCase();
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(key)) return this.scopes[i].get(key) ?? null;
    }
    if (this.globals.has(key)) {
      return this.globals.get(key) ?? null;
    }
    throw new RuntimeError(
      `Variable '${name}' has no value yet (assign it before using it)`,
      line,
      this.activeFile
    );
  }

  private setVar(name: string, val: TurtleValue): void {
    const key = name.toLowerCase();
    if (this.scopes.length > 0 && this.scopes[this.scopes.length - 1].has(key)) {
      this.scopes[this.scopes.length - 1].set(key, val);
    } else if (this.scopes.length > 0 && !this.globals.has(key)) {
      this.scopes[this.scopes.length - 1].set(key, val);
    } else {
      this.globals.set(key, val);
    }
    this.emitInspector();
  }

  private emitInspector(): void {
    const vars: VariableEntry[] = [];
    const seen = new Set<string>();
    const activeScope = this.scopes.length > 0 ? this.scopes[this.scopes.length - 1] : null;
    if (activeScope) {
      activeScope.forEach((value, name) => {
        seen.add(name);
        vars.push({ name, value, type: valueType(value) });
      });
    }
    this.globals.forEach((value, name) => {
      if (!seen.has(name)) {
        vars.push({ name, value, type: valueType(value) });
      }
    });
    const funcs: FunctionEntry[] = [];
    this.functions.forEach((fn) => {
      funcs.push({ name: fn.displayName, params: fn.params, line: fn.line });
    });
    this.hooks.onInspectorUpdate(vars, funcs);
  }

  private hoistFunctions(stmts: AstNode[], file: string | null): void {
    for (const stmt of stmts) {
      if (stmt.kind === 'Learn') {
        const name = String(stmt.name);
        this.functions.set(name.toLowerCase(), {
          displayName: name,
          params: stmt.params as string[],
          body: stmt.body as AstNode[],
          line: stmt.line,
          file,
        });
      }
    }
  }

  private async collectImportedFunctionArities(
    code: string,
    fromFile: string | null,
    visited: Set<string>,
    out: Map<string, number>
  ): Promise<void> {
    if (!this.hooks.resolveImport) return;
    const tokens = tokenize(code, false);
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.type === 'keyword' && tok.value.toLowerCase() === 'learn') {
        const nameTok = tokens[i + 1];
        if (nameTok && (nameTok.type === 'identifier' || nameTok.type === 'command')) {
          let params = 0;
          let j = i + 2;
          while (
            j < tokens.length &&
            tokens[j].type !== 'newline' &&
            !(tokens[j].type === 'punctuation' && tokens[j].value === '{')
          ) {
            if (tokens[j].type === 'variable') params++;
            j++;
          }
          const fnKey = nameTok.value.toLowerCase();
          if (!out.has(fnKey)) out.set(fnKey, params);
        }
      } else if (tok.type === 'command' && tok.value.toLowerCase() === 'import') {
        const argTok = tokens[i + 1];
        if (argTok && argTok.type === 'string') {
          const target = argTok.value.trim();
          if (!target) continue;
          const resolved = await this.hooks.resolveImport(target, fromFile);
          if (!resolved.ok || typeof resolved.code !== 'string') continue;
          const displayName = resolved.path || resolved.filename || target;
          const key = displayName.replace(/\\/g, '/').toLowerCase();
          if (visited.has(key)) continue;
          visited.add(key);
          await this.collectImportedFunctionArities(resolved.code, displayName, visited, out);
        }
      }
    }
  }

  public async run(code: string, keepWorld = false, sourceFile: string | null = null): Promise<AstNode | null> {
    if (!keepWorld) {
      this.globals.clear();
      this.scopes = [];
      this.functions.clear();
    }
    this.stepCount = 0;
    this.importedFiles.clear();
    this.preScannedArities = new Map<string, number>();
    if (keepWorld) {
      this.functions.forEach((fn, key) => {
        this.preScannedArities.set(key, fn.params.length);
      });
    }
    this.importDepth = 0;
    this.mainFile = sourceFile;
    this.activeFile = sourceFile;
    const preScanVisited = new Set<string>();
    if (sourceFile) {
      const srcKey = sourceFile.replace(/\\/g, '/').toLowerCase();
      this.importedFiles.add(srcKey);
      preScanVisited.add(srcKey);
    }

    // Pre-scan imported `learn` signatures so calls like `$s = mix $s, "h"` parse without needing parentheses
    await this.collectImportedFunctionArities(
      code,
      sourceFile,
      preScanVisited,
      this.preScannedArities
    );

    const { ast, error, errorLine, errorFile } = parseTurtleScript(
      code,
      sourceFile,
      this.preScannedArities
    );
    if (error || !ast) {
      this.hooks.onError(error || 'Syntax error', errorLine || 1, errorFile ?? sourceFile);
      return null;
    }

    // Hoist learn declarations
    this.hoistFunctions(ast.children || [], sourceFile);
    this.emitInspector();

    try {
      await this.execBlock(ast.children || []);
    } catch (e) {
      if (e instanceof ControlSignal) {
        if (e.kind === 'exit') return ast;
      } else if (e instanceof Error && e.message === '__ABORT__') {
        return ast;
      } else if (e instanceof ParseError || e instanceof RuntimeError) {
        const errFile = e.file !== undefined ? e.file : this.activeFile;
        this.hooks.onError(e.message, e.line, errFile ?? null);
      } else {
        const errMsg = e instanceof Error ? e.message : String(e);
        const lineMatch = errMsg.match(/at line (\d+)/i);
        const errLine = lineMatch ? Number(lineMatch[1]) : 1;
        this.hooks.onError(errMsg, errLine, this.activeFile);
      }
    } finally {
      this.activeFile = null;
      this.importDepth = 0;
      this.hooks.onLineChange(null);
      this.hooks.onStateChange({ ...this.state });
      this.emitInspector();
    }
    return ast;
  }

  private async tick(line: number): Promise<void> {
    if (this.hooks.shouldAbort()) {
      throw new Error('__ABORT__');
    }
    await this.hooks.waitIfPaused(line);
    const speed = this.hooks.getSpeed();
    if (speed !== 'full-no-highlight' && this.importDepth === 0 && this.activeFile === this.mainFile) {
      this.hooks.onLineChange(line);
    }
    this.stepCount++;
    if (speed === 'slow') {
      await sleep(16);
    } else if (speed === 'slower') {
      await sleep(90);
    } else if (speed === 'slowest') {
      await sleep(260);
    } else if (speed === 'full' && this.stepCount % 8 === 0) {
      await sleep(0);
    } else if (speed === 'full-no-highlight' && this.stepCount % 120 === 0) {
      await sleep(0);
    }
  }

  private async execBlock(stmts: AstNode[]): Promise<void> {
    for (const stmt of stmts) {
      if (stmt.kind === 'Learn') continue;
      await this.execNode(stmt);
    }
  }

  private async execNode(node: AstNode): Promise<TurtleValue> {
    if (this.hooks.shouldAbort()) throw new Error('__ABORT__');
    if (node.kind === 'Learn') return null;

    if (
      node.kind === 'Call' ||
      node.kind === 'Assign' ||
      node.kind === 'Repeat' ||
      node.kind === 'While' ||
      node.kind === 'If' ||
      node.kind === 'For' ||
      node.kind === 'Return' ||
      node.kind === 'Break' ||
      node.kind === 'Exit'
    ) {
      await this.tick(node.line);
    }

    switch (node.kind) {
      case 'Number':
      case 'String':
      case 'Boolean':
        return node.value as TurtleValue;

      case 'Variable':
        return this.getVar(node.name as string, node.line);

      case 'Assign': {
        const val = await this.execNode((node.children as AstNode[])[0]);
        this.setVar(node.name as string, val);
        return val;
      }

      case 'Break':
        throw new ControlSignal('break');

      case 'Exit':
        throw new ControlSignal('exit');

      case 'Return': {
        const val = node.expr ? await this.execNode(node.expr as AstNode) : null;
        throw new ControlSignal('return', val);
      }

      case 'Repeat': {
        const times = Math.max(0, Math.floor(toNum(await this.execNode(node.count as AstNode))));
        const body = (node.children as AstNode[]).slice(1);
        for (let i = 0; i < times; i++) {
          try {
            await this.execBlock(body);
          } catch (sig) {
            if (sig instanceof ControlSignal && sig.kind === 'break') break;
            throw sig;
          }
        }
        return null;
      }

      case 'While': {
        let guard = 0;
        while (toBool(await this.execNode(node.condition as AstNode))) {
          if (++guard > 50000) throw new Error('Loop exceeded maximum iterations');
          try {
            await this.execBlock(node.body as AstNode[]);
          } catch (sig) {
            if (sig instanceof ControlSignal && sig.kind === 'break') break;
            throw sig;
          }
        }
        return null;
      }

      case 'For': {
        const varName = node.varName as string;
        const start = toNumStrict(await this.execNode(node.startExpr as AstNode), node.line);
        const end = toNumStrict(await this.execNode(node.endExpr as AstNode), node.line);
        const step = node.stepExpr
          ? toNumStrict(await this.execNode(node.stepExpr as AstNode), node.line)
          : start <= end
          ? 1
          : -1;
        if (step === 0) {
          throw new RuntimeError(`Step value in 'for' loop cannot be 0`, node.line);
        }
        const body = node.body as AstNode[];
        let guard = 0;
        for (let v = start; step > 0 ? v <= end : v >= end; v += step) {
          if (++guard > 50000) throw new RuntimeError('For loop exceeded maximum iterations', node.line);
          this.setVar(varName, v);
          try {
            await this.execBlock(body);
          } catch (sig) {
            if (sig instanceof ControlSignal && sig.kind === 'break') break;
            throw sig;
          }
        }
        return null;
      }

      case 'If': {
        const cond = toBool(await this.execNode(node.condition as AstNode));
        if (cond) {
          await this.execBlock(node.thenBody as AstNode[]);
        } else if (node.elseBody && (node.elseBody as AstNode[]).length > 0) {
          await this.execBlock(node.elseBody as AstNode[]);
        }
        return null;
      }

      case 'Unary': {
        const val = await this.execNode(node.operand as AstNode);
        if (node.op === '-') return -toNumStrict(val, node.line);
        if (node.op === '+') return toNumStrict(val, node.line);
        if (node.op === 'not') return !toBool(val);
        return val;
      }

      case 'Binary': {
        const op = node.op as string;
        const l = await this.execNode(node.left as AstNode);
        const r = await this.execNode(node.right as AstNode);
        if (op === '+') {
          if (typeof l === 'string' || typeof r === 'string') return toStr(l) + toStr(r);
          const res = toNumStrict(l, node.line) + toNumStrict(r, node.line);
          if (!Number.isFinite(res)) throw new RuntimeError(`Math result overflowed (not a finite number)`, node.line);
          return res;
        }
        if (op === '-') {
          const res = toNumStrict(l, node.line) - toNumStrict(r, node.line);
          if (!Number.isFinite(res)) throw new RuntimeError(`Math result overflowed (not a finite number)`, node.line);
          return res;
        }
        if (op === '*') {
          const res = toNumStrict(l, node.line) * toNumStrict(r, node.line);
          if (!Number.isFinite(res)) throw new RuntimeError(`Math result overflowed (not a finite number)`, node.line);
          return res;
        }
        if (op === '/') {
          const d = toNumStrict(r, node.line);
          if (d === 0) throw new RuntimeError(`Cannot divide by zero`, node.line);
          const res = toNumStrict(l, node.line) / d;
          if (!Number.isFinite(res)) throw new RuntimeError(`Math result overflowed (not a finite number)`, node.line);
          return res;
        }
        if (op === '^') {
          const res = Math.pow(toNumStrict(l, node.line), toNumStrict(r, node.line));
          if (!Number.isFinite(res)) throw new RuntimeError(`Math result overflowed (not a finite number)`, node.line);
          return res;
        }
        if (op === '==') return l === r || (typeof l !== 'string' && typeof r !== 'string' && toNum(l) === toNum(r));
        if (op === '!=') return !(l === r || (typeof l !== 'string' && typeof r !== 'string' && toNum(l) === toNum(r)));
        if (op === '<') return toNumStrict(l, node.line) < toNumStrict(r, node.line);
        if (op === '>') return toNumStrict(l, node.line) > toNumStrict(r, node.line);
        if (op === '<=') return toNumStrict(l, node.line) <= toNumStrict(r, node.line);
        if (op === '>=') return toNumStrict(l, node.line) >= toNumStrict(r, node.line);
        if (op === 'and') return toBool(l) && toBool(r);
        if (op === 'or') return toBool(l) || toBool(r);
        return null;
      }

      case 'Call':
        return this.execCall(node);
    }
    return null;
  }

  private async execCall(node: AstNode): Promise<TurtleValue> {
    const cmd = node.canonical as string;
    const rawName = (node.name as string).toLowerCase();
    const argNodes = (node.args as AstNode[]) || [];
    const args: TurtleValue[] = [];
    for (const a of argNodes) {
      args.push(await this.execNode(a));
    }

    const move = (dist: number) => {
      const rad = ((this.state.direction - 90) * Math.PI) / 180;
      const x1 = this.state.x;
      const y1 = this.state.y;
      const x2 = x1 + Math.cos(rad) * dist;
      const y2 = y1 + Math.sin(rad) * dist;
      this.state.x = x2;
      this.state.y = y2;
      if (this.state.penDown) {
        this.hooks.onDraw({
          type: 'line',
          x1,
          y1,
          x2,
          y2,
          color: [...this.state.penColor],
          width: this.state.penWidth,
        });
      }
      this.hooks.onStateChange({ ...this.state });
    };

    const requireArgs = (min: number, label = node.name as string) => {
      if (args.length < min) {
        const plural = min === 1 ? 'argument' : 'arguments';
        throw new RuntimeError(`'${label}' requires ${min} ${plural} (got ${args.length})`, node.line);
      }
    };
    const numArg = (idx: number) => toNumStrict(args[idx], node.line);

    switch (cmd) {
      case 'forward':
        requireArgs(1);
        move(numArg(0));
        return null;
      case 'backward':
        requireArgs(1);
        move(-numArg(0));
        return null;
      case 'turnleft':
        requireArgs(1);
        this.state.direction = (this.state.direction - numArg(0)) % 360;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'turnright':
        requireArgs(1);
        this.state.direction = (this.state.direction + numArg(0)) % 360;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'direction':
        requireArgs(1);
        this.state.direction = numArg(0) % 360;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'getdirection':
        return this.state.direction;
      case 'center':
        this.state.x = this.state.canvasWidth / 2;
        this.state.y = this.state.canvasHeight / 2;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'go':
        requireArgs(2);
        this.state.x = numArg(0);
        this.state.y = numArg(1);
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'gox':
        requireArgs(1);
        this.state.x = numArg(0);
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'goy':
        requireArgs(1);
        this.state.y = numArg(0);
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'getx':
        return this.state.x;
      case 'gety':
        return this.state.y;
      case 'penup':
        this.state.penDown = false;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'pendown':
        this.state.penDown = true;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'penwidth':
        requireArgs(1);
        this.state.penWidth = Math.max(0.5, numArg(0));
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'pencolor':
        requireArgs(3);
        this.state.penColor = [clampByte(numArg(0)), clampByte(numArg(1)), clampByte(numArg(2))];
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'canvassize': {
        requireArgs(2);
        const w = Math.max(100, Math.min(2000, Math.round(numArg(0))));
        const h = Math.max(100, Math.min(2000, Math.round(numArg(1))));
        this.state.canvasWidth = w;
        this.state.canvasHeight = h;
        this.hooks.onDraw({ type: 'canvasSize', width: w, height: h });
        this.hooks.onStateChange({ ...this.state });
        return null;
      }
      case 'canvascolor': {
        requireArgs(3);
        const r = clampByte(numArg(0));
        const g = clampByte(numArg(1));
        const b = clampByte(numArg(2));
        this.state.canvasColor = [r, g, b];
        this.hooks.onDraw({ type: 'canvasColor', r, g, b });
        this.hooks.onStateChange({ ...this.state });
        return null;
      }
      case 'clear':
        this.hooks.onDraw({ type: 'clear' });
        return null;
      case 'reset':
        // Reset turtle, pen, and canvas state without wiping hoisted learn declarations
        this.state = createInitialTurtleState();
        this.hooks.onDraw({ type: 'canvasSize', width: 400, height: 400 });
        this.hooks.onDraw({ type: 'canvasColor', r: 255, g: 255, b: 255 });
        this.hooks.onDraw({ type: 'clear' });
        this.hooks.onStateChange({ ...this.state });
        this.emitInspector();
        return null;
      case 'spriteshow':
        this.state.spriteVisible = true;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'spritehide':
        this.state.spriteVisible = false;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'fontsize':
        requireArgs(1);
        this.state.fontSize = Math.max(6, Math.min(120, numArg(0)));
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'print':
        requireArgs(1);
        this.hooks.onDraw({
          type: 'text',
          x: this.state.x,
          y: this.state.y,
          text: toStr(args[0]),
          color: [...this.state.penColor],
          fontSize: this.state.fontSize,
          direction: this.state.direction,
        });
        return null;
      case 'wait':
        requireArgs(1);
        await sleep(Math.max(0, Math.min(10000, numArg(0) * 1000)));
        return null;
      case 'round':
        requireArgs(1);
        return Math.round(numArg(0));
      case 'random': {
        requireArgs(2);
        const a = numArg(0);
        const b = numArg(1);
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        return min + Math.random() * (max - min);
      }
      case 'mod': {
        requireArgs(2);
        const a = numArg(0);
        const d = numArg(1);
        if (d === 0) throw new RuntimeError(`Cannot use 'mod' with divisor 0`, node.line);
        return a % d;
      }
      case 'sqrt': {
        requireArgs(1);
        const v = numArg(0);
        if (v < 0) throw new RuntimeError(`Cannot take sqrt of a negative number (${v})`, node.line);
        return Math.sqrt(v);
      }
      case 'exp': {
        requireArgs(1);
        const res = Math.exp(numArg(0));
        if (!Number.isFinite(res)) throw new RuntimeError(`Math result overflowed (not a finite number)`, node.line);
        return res;
      }
      case 'pi':
        return Math.PI;
      case 'sin':
        requireArgs(1);
        return Math.sin((numArg(0) * Math.PI) / 180);
      case 'cos':
        requireArgs(1);
        return Math.cos((numArg(0) * Math.PI) / 180);
      case 'tan':
        requireArgs(1);
        return Math.tan((numArg(0) * Math.PI) / 180);
      case 'arcsin': {
        requireArgs(1);
        const v = numArg(0);
        if (v < -1 || v > 1) throw new RuntimeError(`Input to 'arcsin' must be between -1 and 1 (got ${v})`, node.line);
        return (Math.asin(v) * 180) / Math.PI;
      }
      case 'arccos': {
        requireArgs(1);
        const v = numArg(0);
        if (v < -1 || v > 1) throw new RuntimeError(`Input to 'arccos' must be between -1 and 1 (got ${v})`, node.line);
        return (Math.acos(v) * 180) / Math.PI;
      }
      case 'arctan':
        requireArgs(1);
        return (Math.atan(numArg(0)) * 180) / Math.PI;
      case 'message':
        requireArgs(1);
        await this.hooks.onMessage(toStr(args[0]));
        return null;
      case 'ask':
        requireArgs(1);
        return parseAskInput(await this.hooks.onAsk(toStr(args[0])));
      case 'assert':
        requireArgs(1);
        if (!toBool(args[0])) {
          throw new RuntimeError(`Assertion failed`, node.line);
        }
        return null;
      case 'rectangle':
        requireArgs(2);
        this.hooks.onDraw({
          type: 'shape',
          shape: 'rectangle',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction,
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [numArg(0), numArg(1)],
        });
        return null;
      case 'ellipse':
        requireArgs(2);
        this.hooks.onDraw({
          type: 'shape',
          shape: 'ellipse',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction,
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [numArg(0), numArg(1)],
        });
        return null;
      case 'polygon':
        requireArgs(2);
        this.hooks.onDraw({
          type: 'shape',
          shape: 'polygon',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction + (args.length >= 3 ? numArg(2) : 0),
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [numArg(0), numArg(1), args.length >= 4 ? numArg(3) : 1],
        });
        return null;
      case 'triangle':
        requireArgs(3);
        this.hooks.onDraw({
          type: 'shape',
          shape: 'triangle',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction + (args.length >= 4 ? numArg(3) : 0),
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [numArg(0), numArg(1), numArg(2)],
        });
        return null;
      case 'import': {
        requireArgs(1);
        const rawTarget = toStr(args[0]).trim();
        if (!rawTarget) {
          throw new RuntimeError(`'import' requires a filename`, node.line, this.activeFile);
        }
        if (!this.hooks.resolveImport) {
          throw new RuntimeError(
            `Cannot import "${rawTarget}": file import is not available`,
            node.line,
            this.activeFile
          );
        }
        const resolved = await this.hooks.resolveImport(rawTarget, this.activeFile);
        if (!resolved.ok || typeof resolved.code !== 'string') {
          throw new RuntimeError(
            resolved.error || `Cannot import "${rawTarget}": file not found`,
            node.line,
            this.activeFile
          );
        }
        const displayName = resolved.path || resolved.filename || rawTarget;
        const canonicalKey = displayName.replace(/\\/g, '/').toLowerCase();
        // Run-once per execution: skip duplicates and break circular imports (A -> B -> A)
        if (this.importedFiles.has(canonicalKey)) {
          return null;
        }
        this.importedFiles.add(canonicalKey);

        const parsed = parseTurtleScript(resolved.code, displayName, this.preScannedArities);
        if (parsed.error || !parsed.ast) {
          throw new ParseError(parsed.error || 'Syntax error', parsed.errorLine || 1, displayName);
        }

        const prevFile = this.activeFile;
        this.activeFile = displayName;
        this.importDepth++;
        try {
          this.hoistFunctions(parsed.ast.children || [], displayName);
          this.emitInspector();
          await this.execBlock(parsed.ast.children || []);
        } catch (err) {
          if ((err instanceof RuntimeError || err instanceof ParseError) && err.file === undefined) {
            err.file = this.activeFile;
          }
          throw err;
        } finally {
          this.activeFile = prevFile;
          this.importDepth--;
        }
        return null;
      }
    }

    // User-defined function via `learn`
    const fn = this.functions.get(rawName);
    if (fn) {
      if (this.scopes.length > 64) {
        throw new RuntimeError('Maximum call depth exceeded (possible infinite recursion)', node.line, this.activeFile);
      }
      if (args.length < fn.params.length) {
        const plural = fn.params.length === 1 ? 'argument' : 'arguments';
        throw new RuntimeError(
          `Function '${fn.displayName}' requires ${fn.params.length} ${plural} (got ${args.length})`,
          node.line,
          this.activeFile
        );
      }
      const localScope = new Map<string, TurtleValue>();
      fn.params.forEach((p, idx) => {
        localScope.set(p.toLowerCase(), args[idx]);
      });
      this.scopes.push(localScope);
      const prevFile = this.activeFile;
      const enteringImported = fn.file !== undefined && fn.file !== this.mainFile;
      if (fn.file !== undefined) this.activeFile = fn.file;
      if (enteringImported) this.importDepth++;
      try {
        await this.execBlock(fn.body);
      } catch (sig) {
        if (sig instanceof ControlSignal && sig.kind === 'return') {
          return sig.value;
        }
        if ((sig instanceof RuntimeError || sig instanceof ParseError) && sig.file === undefined) {
          sig.file = this.activeFile;
        }
        throw sig;
      } finally {
        this.activeFile = prevFile;
        if (enteringImported) this.importDepth--;
        this.scopes.pop();
        this.emitInspector();
      }
      return null;
    }

    const suggestion = findClosestCommand(node.name as string);
    throw new RuntimeError(
      suggestion
        ? `Unknown command '${node.name}' — did you mean '${suggestion}'?`
        : `Unknown command '${node.name}'`,
      node.line,
      this.activeFile
    );
  }
}

export function highlightLineTokens(lineText: string): Token[] {
  return tokenize(lineText, true);
}
