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

export interface RuntimeHooks {
  onStateChange: (state: TurtleState) => void;
  onDraw: (cmd: DrawCommand) => void;
  onInspectorUpdate: (vars: VariableEntry[], funcs: FunctionEntry[]) => void;
  onLineChange: (line: number | null) => void;
  onError: (msg: string, line: number) => void;
  onMessage: (text: string) => Promise<void>;
  onAsk: (prompt: string) => Promise<string>;
  getSpeed: () => ExecutionSpeed;
  shouldAbort: () => boolean;
  waitIfPaused: (line: number) => Promise<void>;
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

    // String
    if (ch === '"') {
      i += 1;
      column += 1;
      let str = '';
      while (i < len && code[i] !== '"') {
        if (code[i] === '\\' && i + 1 < len) {
          const next = code[i + 1];
          if (next === 'n') str += '\n';
          else if (next === 't') str += '\t';
          else str += next;
          i += 2;
          column += 2;
        } else {
          if (code[i] === '\n') {
            line += 1;
            column = 1;
          } else {
            column += 1;
          }
          str += code[i];
          i += 1;
        }
      }
      if (i < len && code[i] === '"') {
        i += 1;
        column += 1;
      }
      push('string', includeWhitespace ? code.slice(start, i) : str, startLine, startCol, start, i);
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
      push('variable', code.slice(start, i), startLine, startCol, start, i);
      continue;
    }

    // Number
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(code[i + 1] || ''))) {
      let hasDot = ch === '.';
      i += 1;
      column += 1;
      while (i < len && (/[0-9]/.test(code[i]) || (!hasDot && code[i] === '.'))) {
        if (code[i] === '.') hasDot = true;
        i += 1;
        column += 1;
      }
      push('number', code.slice(start, i), startLine, startCol, start, i);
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

    // Unknown char
    i += 1;
    column += 1;
    push('punctuation', ch, startLine, startCol, start, i);
  }

  if (!includeWhitespace) {
    tokens.push({ type: 'eof', value: '', line, column, start: i, end: i });
  }
  return tokens;
}

class ParseError extends Error {
  line: number;
  constructor(msg: string, line: number) {
    super(msg);
    this.line = line;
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

  constructor(tokens: Token[]) {
    this.tokens = tokens;
    // First pass: collect learned function names and arity so calls work before or after definition
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type === 'keyword' && tokens[i].value.toLowerCase() === 'learn') {
        const nameTok = tokens[i + 1];
        if (nameTok && (nameTok.type === 'identifier' || nameTok.type === 'command')) {
          let params = 0;
          let j = i + 2;
          while (j < tokens.length && tokens[j].type !== 'punctuation' && tokens[j].type !== 'newline') {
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
      throw new ParseError(`Expected '}' to close block`, close.line);
    }
    this.next();
    return stmts;
  }

  private parseStatement(): AstNode {
    const tok = this.peek();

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
    }

    if (tok.type === 'variable') {
      const nextTok = this.peek(1);
      if (nextTok.type === 'operator' && nextTok.value === '=') {
        this.next();
        this.next();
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
    if (expected === undefined || expected <= 1) return true;

    let depth = 0;
    let hasTopLevelComma = false;
    let isEmpty = false;
    for (let i = this.pos; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      if (t.type === 'punctuation' && t.value === '(') {
        depth++;
        if (i === this.pos && this.tokens[i + 1]?.type === 'punctuation' && this.tokens[i + 1].value === ')') {
          isEmpty = true;
          break;
        }
      } else if (t.type === 'punctuation' && t.value === ')') {
        depth--;
        if (depth === 0) break;
      } else if (depth === 1 && t.type === 'punctuation' && t.value === ',') {
        hasTopLevelComma = true;
        break;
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
      this.next();
      if (!(this.peek().type === 'punctuation' && this.peek().value === ')')) {
        args.push(this.parseExpression());
        while (this.peek().type === 'punctuation' && this.peek().value === ',') {
          this.next();
          args.push(this.parseExpression());
        }
      }
      if (this.peek().type === 'punctuation' && this.peek().value === ')') {
        this.next();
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

    if (tok.type === 'punctuation' && tok.value === '(') {
      this.next();
      const expr = this.parseExpression();
      if (this.peek().type === 'punctuation' && this.peek().value === ')') {
        this.next();
      } else {
        throw new ParseError(`Expected closing ')'`, this.peek().line);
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

    throw new ParseError(`Unexpected token '${tok.value || 'end of file'}'`, tok.line);
  }
}

export function parseTurtleScript(code: string): { ast: AstNode | null; error: string | null; errorLine: number | null } {
  try {
    const tokens = tokenize(code, false);
    const parser = new Parser(tokens);
    const ast = parser.parse();
    return { ast, error: null, errorLine: null };
  } catch (err) {
    if (err instanceof ParseError) {
      return { ast: null, error: err.message, errorLine: err.line };
    }
    return { ast: null, error: String(err), errorLine: 1 };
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
      throw new Error(`Invalid number at line ${line}`);
    }
    return v;
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string') {
    const n = parseStrictNumericString(v);
    if (n === null) {
      throw new Error(`Cannot use "${v}" as a number at line ${line}`);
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
  private functions = new Map<string, { params: string[]; body: AstNode[]; line: number; displayName: string }>();
  private hooks: RuntimeHooks;
  private stepCount = 0;

  constructor(hooks: RuntimeHooks) {
    this.hooks = hooks;
  }

  public resetWorld(): void {
    this.state = createInitialTurtleState();
    this.globals.clear();
    this.scopes = [];
    this.functions.clear();
    this.hooks.onDraw({ type: 'canvasSize', width: 400, height: 400 });
    this.hooks.onDraw({ type: 'canvasColor', r: 255, g: 255, b: 255 });
    this.hooks.onDraw({ type: 'clear' });
    this.hooks.onStateChange({ ...this.state });
    this.emitInspector();
  }

  private getVar(name: string): TurtleValue {
    const key = name.toLowerCase();
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      if (this.scopes[i].has(key)) return this.scopes[i].get(key) ?? null;
    }
    return this.globals.get(key) ?? 0;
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

  public async run(code: string, keepWorld = false): Promise<AstNode | null> {
    if (!keepWorld) {
      this.globals.clear();
      this.scopes = [];
      this.functions.clear();
    }
    this.stepCount = 0;

    const { ast, error, errorLine } = parseTurtleScript(code);
    if (error || !ast) {
      this.hooks.onError(error || 'Syntax error', errorLine || 1);
      return null;
    }

    // Hoist learn declarations
    for (const stmt of ast.children || []) {
      if (stmt.kind === 'Learn') {
        const name = String(stmt.name);
        this.functions.set(name.toLowerCase(), {
          displayName: name,
          params: stmt.params as string[],
          body: stmt.body as AstNode[],
          line: stmt.line,
        });
      }
    }
    this.emitInspector();

    try {
      await this.execBlock(ast.children || []);
    } catch (e) {
      if (e instanceof ControlSignal) {
        if (e.kind === 'exit') return ast;
      } else if (e instanceof Error && e.message === '__ABORT__') {
        return ast;
      } else {
        const errMsg = e instanceof Error ? e.message : String(e);
        const lineMatch = errMsg.match(/at line (\d+)/i);
        const errLine = lineMatch ? Number(lineMatch[1]) : 1;
        this.hooks.onError(errMsg, errLine);
      }
    } finally {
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
    if (speed !== 'full-no-highlight') {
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
        return this.getVar(node.name as string);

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
        const start = toNum(await this.execNode(node.startExpr as AstNode));
        const end = toNum(await this.execNode(node.endExpr as AstNode));
        const step = node.stepExpr ? toNum(await this.execNode(node.stepExpr as AstNode)) : start <= end ? 1 : -1;
        if (step === 0) return null;
        const body = node.body as AstNode[];
        let guard = 0;
        for (let v = start; step > 0 ? v <= end : v >= end; v += step) {
          if (++guard > 50000) throw new Error('For loop exceeded maximum iterations');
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
          return toNumStrict(l, node.line) + toNumStrict(r, node.line);
        }
        if (op === '-') return toNumStrict(l, node.line) - toNumStrict(r, node.line);
        if (op === '*') return toNumStrict(l, node.line) * toNumStrict(r, node.line);
        if (op === '/') {
          const d = toNumStrict(r, node.line);
          return d === 0 ? 0 : toNumStrict(l, node.line) / d;
        }
        if (op === '^') return Math.pow(toNumStrict(l, node.line), toNumStrict(r, node.line));
        if (op === '==') return l === r || (typeof l !== 'string' && typeof r !== 'string' && toNum(l) === toNum(r));
        if (op === '!=') return !(l === r || (typeof l !== 'string' && typeof r !== 'string' && toNum(l) === toNum(r)));
        if (op === '<') return toNum(l) < toNum(r);
        if (op === '>') return toNum(l) > toNum(r);
        if (op === '<=') return toNum(l) <= toNum(r);
        if (op === '>=') return toNum(l) >= toNum(r);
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

    switch (cmd) {
      case 'forward':
        move(toNum(args[0]));
        return null;
      case 'backward':
        move(-toNum(args[0]));
        return null;
      case 'turnleft':
        this.state.direction = (this.state.direction - toNum(args[0])) % 360;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'turnright':
        this.state.direction = (this.state.direction + toNum(args[0])) % 360;
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'direction':
        this.state.direction = toNum(args[0]) % 360;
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
        this.state.x = toNum(args[0]);
        this.state.y = toNum(args[1]);
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'gox':
        this.state.x = toNum(args[0]);
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'goy':
        this.state.y = toNum(args[0]);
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
        this.state.penWidth = Math.max(0.5, toNum(args[0]));
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'pencolor':
        this.state.penColor = [clampByte(toNum(args[0])), clampByte(toNum(args[1])), clampByte(toNum(args[2]))];
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'canvassize': {
        const w = Math.max(100, Math.min(2000, Math.round(toNum(args[0]))));
        const h = Math.max(100, Math.min(2000, Math.round(toNum(args[1]))));
        this.state.canvasWidth = w;
        this.state.canvasHeight = h;
        this.hooks.onDraw({ type: 'canvasSize', width: w, height: h });
        this.hooks.onStateChange({ ...this.state });
        return null;
      }
      case 'canvascolor': {
        const r = clampByte(toNum(args[0]));
        const g = clampByte(toNum(args[1]));
        const b = clampByte(toNum(args[2]));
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
        this.state.fontSize = Math.max(6, Math.min(120, toNum(args[0])));
        this.hooks.onStateChange({ ...this.state });
        return null;
      case 'print':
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
        await sleep(Math.max(0, Math.min(10000, toNum(args[0]) * 1000)));
        return null;
      case 'round':
        return Math.round(toNum(args[0]));
      case 'random': {
        const a = toNum(args[0]);
        const b = toNum(args[1]);
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        return min + Math.random() * (max - min);
      }
      case 'mod': {
        const d = toNum(args[1]);
        return d === 0 ? 0 : toNum(args[0]) % d;
      }
      case 'sqrt':
        return Math.sqrt(Math.max(0, toNum(args[0])));
      case 'exp':
        return Math.exp(toNum(args[0]));
      case 'pi':
        return Math.PI;
      case 'sin':
        return Math.sin((toNum(args[0]) * Math.PI) / 180);
      case 'cos':
        return Math.cos((toNum(args[0]) * Math.PI) / 180);
      case 'tan':
        return Math.tan((toNum(args[0]) * Math.PI) / 180);
      case 'arcsin':
        return (Math.asin(Math.max(-1, Math.min(1, toNum(args[0])))) * 180) / Math.PI;
      case 'arccos':
        return (Math.acos(Math.max(-1, Math.min(1, toNum(args[0])))) * 180) / Math.PI;
      case 'arctan':
        return (Math.atan(toNum(args[0])) * 180) / Math.PI;
      case 'message':
        await this.hooks.onMessage(toStr(args[0]));
        return null;
      case 'ask':
        return parseAskInput(await this.hooks.onAsk(toStr(args[0])));
      case 'assert':
        if (!toBool(args[0])) {
          throw new Error(`Assertion failed at line ${node.line}`);
        }
        return null;
      case 'rectangle':
        this.hooks.onDraw({
          type: 'shape',
          shape: 'rectangle',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction,
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [toNum(args[0]), toNum(args[1])],
        });
        return null;
      case 'ellipse':
        this.hooks.onDraw({
          type: 'shape',
          shape: 'ellipse',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction,
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [toNum(args[0]), toNum(args[1])],
        });
        return null;
      case 'polygon':
        this.hooks.onDraw({
          type: 'shape',
          shape: 'polygon',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction + (args.length >= 3 ? toNum(args[2]) : 0),
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [
            toNum(args[0]),
            toNum(args[1]),
            args.length >= 4 ? toNum(args[3]) : 1,
          ],
        });
        return null;
      case 'triangle':
        this.hooks.onDraw({
          type: 'shape',
          shape: 'triangle',
          x: this.state.x,
          y: this.state.y,
          direction: this.state.direction + (args.length >= 4 ? toNum(args[3]) : 0),
          color: [...this.state.penColor],
          width: this.state.penWidth,
          args: [toNum(args[0]), toNum(args[1]), toNum(args[2])],
        });
        return null;
    }

    // User-defined function via `learn`
    const fn = this.functions.get(rawName);
    if (fn) {
      if (this.scopes.length > 64) {
        throw new Error('Maximum call depth exceeded');
      }
      const localScope = new Map<string, TurtleValue>();
      fn.params.forEach((p, idx) => {
        localScope.set(p.toLowerCase(), args[idx] ?? 0);
      });
      this.scopes.push(localScope);
      try {
        await this.execBlock(fn.body);
      } catch (sig) {
        if (sig instanceof ControlSignal && sig.kind === 'return') {
          return sig.value;
        }
        throw sig;
      } finally {
        this.scopes.pop();
        this.emitInspector();
      }
      return null;
    }

    throw new Error(`Unknown command '${node.name}' at line ${node.line}`);
  }
}

export function highlightLineTokens(lineText: string): Token[] {
  return tokenize(lineText, true);
}
