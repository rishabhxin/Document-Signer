(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  /**
   * Stage 1: Split a mixed PHP/HTML source string into ordered segments:
   *   { type: 'html', value, startLine }
   *   { type: 'php', shortEcho: boolean, code, startLine, unclosed: boolean }
   * Properly skips '?>' appearing inside PHP strings, heredocs, or comments,
   * and cleanly handles PHP files that omit the closing '?>' (WordPress standard).
   */
  function splitHtmlAndPhpSegments(source) {
    const src = String(source || '');
    const segments = [];
    const len = src.length;
    let i = 0;
    let line = 1;

    const advanceLines = (text) => {
      for (let k = 0; k < text.length; k++) {
        if (text.charCodeAt(k) === 10) line++;
      }
    };

    while (i < len) {
      // Find next PHP opening tag: <?php or <?= (avoid <?xml)
      let openIdx = -1;
      let searchFrom = i;
      while (searchFrom < len) {
        const idx = src.indexOf('<?', searchFrom);
        if (idx === -1) break;
        const ahead = src.slice(idx + 2, idx + 6).toLowerCase();
        if (ahead.startsWith('xml')) {
          searchFrom = idx + 5;
          continue;
        }
        if (ahead.startsWith('php') && (idx + 5 >= len || /[\s\r\n/(*]/.test(src[idx + 5]))) {
          openIdx = idx;
          break;
        }
        if (src[idx + 2] === '=') {
          openIdx = idx;
          break;
        }
        // Short open tag <? followed by whitespace
        if (idx + 2 < len && /[\s\r\n]/.test(src[idx + 2])) {
          openIdx = idx;
          break;
        }
        searchFrom = idx + 2;
      }

      if (openIdx === -1) {
        const rest = src.slice(i);
        if (rest.length) {
          segments.push({ type: 'html', value: rest, startLine: line });
          advanceLines(rest);
        }
        break;
      }

      if (openIdx > i) {
        const htmlChunk = src.slice(i, openIdx);
        segments.push({ type: 'html', value: htmlChunk, startLine: line });
        advanceLines(htmlChunk);
      }

      const startLine = line;
      const isShortEcho = src[openIdx + 2] === '=';
      let cursor = isShortEcho
        ? openIdx + 3
        : src.slice(openIdx + 2, openIdx + 5).toLowerCase() === 'php'
          ? openIdx + 5
          : openIdx + 2;

      const codeStart = cursor;
      let foundClose = false;
      let state = 'code'; // code | sq | dq | line_cmt | block_cmt | heredoc
      let heredocTag = '';

      while (cursor < len) {
        const ch = src[cursor];
        const next = cursor + 1 < len ? src[cursor + 1] : '';

        if (ch === '\n') line++;

        if (state === 'code') {
          if (ch === '?' && next === '>') {
            const code = src.slice(codeStart, cursor);
            segments.push({ type: 'php', shortEcho: isShortEcho, code, startLine, unclosed: false });
            cursor += 2;
            foundClose = true;
            break;
          }
          if (ch === '\'') {
            state = 'sq';
            cursor++;
          } else if (ch === '"') {
            state = 'dq';
            cursor++;
          } else if (ch === '/' && next === '/') {
            state = 'line_cmt';
            cursor += 2;
          } else if (ch === '#') {
            state = 'line_cmt';
            cursor++;
          } else if (ch === '/' && next === '*') {
            state = 'block_cmt';
            cursor += 2;
          } else if (ch === '<' && next === '<' && src[cursor + 2] === '<') {
            const hm = src.slice(cursor + 3).match(/^[ \t]*['"]?([A-Za-z_][A-Za-z0-9_]*)['"]?\r?\n/);
            if (hm) {
              heredocTag = hm[1];
              cursor += 3 + hm[0].length;
              line++;
              state = 'heredoc';
            } else {
              cursor++;
            }
          } else {
            cursor++;
          }
        } else if (state === 'sq') {
          if (ch === '\\' && cursor + 1 < len) {
            if (next === '\n') line++;
            cursor += 2;
          } else if (ch === '\'') {
            state = 'code';
            cursor++;
          } else {
            cursor++;
          }
        } else if (state === 'dq') {
          if (ch === '\\' && cursor + 1 < len) {
            if (next === '\n') line++;
            cursor += 2;
          } else if (ch === '"') {
            state = 'code';
            cursor++;
          } else {
            cursor++;
          }
        } else if (state === 'line_cmt') {
          if (ch === '\n') {
            state = 'code';
            cursor++;
          } else if (ch === '?' && next === '>') {
            // PHP allows ?> to terminate a // comment!
            const code = src.slice(codeStart, cursor);
            segments.push({ type: 'php', shortEcho: isShortEcho, code, startLine, unclosed: false });
            cursor += 2;
            foundClose = true;
            break;
          } else {
            cursor++;
          }
        } else if (state === 'block_cmt') {
          if (ch === '*' && next === '/') {
            state = 'code';
            cursor += 2;
          } else {
            cursor++;
          }
        } else if (state === 'heredoc') {
          if (ch === '\n') {
            const restLine = src.slice(cursor + 1);
            const endRe = new RegExp(`^[ \\t]*${heredocTag}\\b;?\\s*(?:\\r?\\n|$)`);
            const em = restLine.match(endRe);
            if (em) {
              cursor += 1 + em[0].length;
              if (em[0].includes('\n')) line++;
              state = 'code';
              continue;
            }
          }
          cursor++;
        }
      }

      if (!foundClose) {
        const code = src.slice(codeStart);
        segments.push({
          type: 'php',
          shortEcho: isShortEcho,
          code,
          startLine,
          unclosed: true,
          syntaxError: state === 'sq' || state === 'dq' ? 'Unclosed PHP string literal' : state === 'block_cmt' ? 'Unclosed PHP block comment' : null,
        });
        cursor = len;
      }

      i = cursor;
    }

    return segments;
  }

  /**
   * Stage 2: Tokenize a single PHP code block into lexical tokens with line numbers.
   */
  function tokenizePhp(code, baseLine = 1) {
    const tokens = [];
    const errors = [];
    const len = code.length;
    let i = 0;
    let line = baseLine;

    const KEYWORDS = new Set([
      'class', 'interface', 'trait', 'abstract', 'final', 'extends', 'implements',
      'function', 'public', 'private', 'protected', 'static', 'const', 'namespace', 'use',
      'if', 'elseif', 'else', 'endif', 'while', 'endwhile', 'for', 'endfor', 'foreach', 'endforeach',
      'switch', 'endswitch', 'case', 'default', 'break', 'continue', 'return',
      'echo', 'print', 'include', 'include_once', 'require', 'require_once',
      'new', 'array', 'true', 'false', 'null', 'as', 'try', 'catch', 'finally', 'throw', 'global'
    ]);

    while (i < len) {
      const ch = code[i];
      const next = i + 1 < len ? code[i + 1] : '';

      if (/\s/.test(ch)) {
        if (ch === '\n') line++;
        i++;
        continue;
      }

      // Comments
      if ((ch === '/' && next === '/') || ch === '#') {
        const start = i;
        const startL = line;
        while (i < len && code[i] !== '\n') i++;
        tokens.push({ type: 'comment', value: code.slice(start, i), line: startL });
        continue;
      }
      if (ch === '/' && next === '*') {
        const start = i;
        const startL = line;
        i += 2;
        let closed = false;
        while (i < len) {
          if (code[i] === '\n') line++;
          if (code[i] === '*' && code[i + 1] === '/') {
            i += 2;
            closed = true;
            break;
          }
          i++;
        }
        if (!closed) errors.push({ line: startL, message: 'Unclosed block comment in PHP.' });
        tokens.push({ type: 'comment', value: code.slice(start, i), line: startL });
        continue;
      }

      // Strings
      if (ch === '\'' || ch === '"') {
        const quote = ch;
        const startL = line;
        i++;
        let val = '';
        let closed = false;
        while (i < len) {
          const c = code[i];
          if (c === '\n') line++;
          if (c === '\\' && i + 1 < len) {
            const esc = code[i + 1];
            if (esc === 'n') val += '\n';
            else if (esc === 't') val += '\t';
            else val += esc;
            i += 2;
            continue;
          }
          if (c === quote) {
            i++;
            closed = true;
            break;
          }
          val += c;
          i++;
        }
        if (!closed) errors.push({ line: startL, message: `Unclosed string literal starting at line ${startL}.` });
        tokens.push({ type: 'string', value: val, quote, line: startL });
        continue;
      }

      // Variables ($foo)
      if (ch === '$' && /[a-zA-Z_]/.test(next)) {
        const start = i;
        i += 2;
        while (i < len && /[a-zA-Z0-9_]/.test(code[i])) i++;
        tokens.push({ type: 'var', value: code.slice(start, i), line });
        continue;
      }

      // Numbers
      if (/[0-9]/.test(ch)) {
        const start = i;
        while (i < len && /[0-9._xXa-fA-F]/.test(code[i])) i++;
        tokens.push({ type: 'number', value: code.slice(start, i), line });
        continue;
      }

      // Identifiers & Keywords (supports namespaced \Foo\Bar)
      if (/[a-zA-Z_\\]/.test(ch)) {
        const start = i;
        i++;
        while (i < len && /[a-zA-Z0-9_\\]/.test(code[i])) i++;
        const word = code.slice(start, i);
        const low = word.toLowerCase();
        tokens.push({ type: KEYWORDS.has(low) ? 'keyword' : 'ident', value: word, lower: low, line });
        continue;
      }

      // Multi-char operators
      const two = ch + next;
      if (['->', '=>', '::', '===', '!==', '==', '!=', '<=', '>=', '&&', '||', '??', '.='].includes(two) || (two === '==' && code[i + 2] === '=')) {
        const three = code.slice(i, i + 3);
        if (three === '===' || three === '!==') {
          tokens.push({ type: 'op', value: three, line });
          i += 3;
        } else {
          tokens.push({ type: 'op', value: two, line });
          i += 2;
        }
        continue;
      }

      // Punctuation
      tokens.push({ type: 'punct', value: ch, line });
      i++;
    }

    return { tokens, errors };
  }

  /**
   * Stage 3: Build a Structured Static AST from a mixed PHP/HTML file.
   * Identifies classes, functions/methods, calls with resolved literal arguments,
   * echo statements, includes, loops, conditionals, comments, and inline HTML.
   */
  function parsePhpFile(source, filePath = 'template.php') {
    const segments = splitHtmlAndPhpSegments(source);
    const ast = {
      type: 'Program',
      filePath,
      nodes: [],         // Ordered sequence of InlineHtml & PhpBlock AST nodes
      classes: [],       // [{ name, line, methods: [...] }]
      functions: [],     // [{ name, visibility, isStatic, line }]
      calls: [],         // [{ name, args: [...], line, inClass, inFunction }]
      includes: [],      // [{ kind, target, line }]
      namespaces: [],    // [string]
      commentsCount: 0,
      hasInlineHtml: false,
      htmlCharCount: 0,
      phpStatementCount: 0,
      parseErrors: [],
    };

    for (const seg of segments) {
      if (seg.type === 'html') {
        const trimmed = seg.value.trim();
        if (trimmed.length > 0) {
          ast.hasInlineHtml = true;
          ast.htmlCharCount += trimmed.length;
        }
        ast.nodes.push({
          type: 'InlineHtml',
          value: seg.value,
          line: seg.startLine,
        });
        continue;
      }

      if (seg.syntaxError) {
        ast.parseErrors.push({ line: seg.startLine, message: seg.syntaxError });
      }

      const { tokens, errors } = tokenizePhp(seg.code, seg.startLine);
      errors.forEach((e) => ast.parseErrors.push(e));

      const codeTokens = [];
      for (const tk of tokens) {
        if (tk.type === 'comment') ast.commentsCount++;
        else codeTokens.push(tk);
      }

      // Balance check for parentheses & braces to catch malformed PHP
      let parenDepth = 0;
      let braceDepth = 0;
      for (const tk of codeTokens) {
        if (tk.type === 'punct') {
          if (tk.value === '(') parenDepth++;
          else if (tk.value === ')') parenDepth--;
          else if (tk.value === '{') braceDepth++;
          else if (tk.value === '}') braceDepth--;
        }
      }
      if (parenDepth !== 0) {
        ast.parseErrors.push({ line: seg.startLine, message: `Unbalanced parentheses in PHP block (${parenDepth > 0 ? 'missing )' : 'extra )'}).` });
      }

      const statements = parseTokenStream(codeTokens, seg.shortEcho, ast);
      ast.phpStatementCount += statements.length;
      ast.nodes.push({
        type: 'PhpBlock',
        shortEcho: seg.shortEcho,
        unclosed: seg.unclosed,
        line: seg.startLine,
        statements,
      });
    }

    return ast;
  }

  /**
   * Parse a flat token list (comments already removed) into structured AST statements.
   */
  function parseTokenStream(tokens, isShortEcho, ast) {
    const stmts = [];
    let pos = 0;
    const len = tokens.length;

    const peek = (offset = 0) => tokens[pos + offset] || null;
    const eat = () => tokens[pos++] || null;

    function readBalancedArgs() {
      const args = [];
      if (peek()?.value !== '(') return args;
      eat(); // '('
      let cur = [];
      let depth = 0;
      while (pos < len) {
        const tk = eat();
        if (tk.value === '(' || tk.value === '[') {
          depth++;
          cur.push(tk);
        } else if (tk.value === ')' && depth === 0) {
          if (cur.length) args.push(summarizeExprTokens(cur));
          break;
        } else if (tk.value === ')' || tk.value === ']') {
          depth = Math.max(0, depth - 1);
          cur.push(tk);
        } else if (tk.value === ',' && depth === 0) {
          args.push(summarizeExprTokens(cur));
          cur = [];
        } else {
          cur.push(tk);
        }
      }
      return args;
    }

    function summarizeExprTokens(tks) {
      if (!tks.length) return { type: 'Empty', raw: '' };
      if (tks.length === 1 && tks[0].type === 'string') {
        return { type: 'StringLiteral', value: tks[0].value, raw: tks[0].value };
      }
      if (tks.length === 1 && tks[0].type === 'number') {
        return { type: 'NumberLiteral', value: Number(tks[0].value), raw: tks[0].value };
      }
      if (tks.length === 1 && tks[0].type === 'var') {
        return { type: 'Variable', name: tks[0].value, raw: tks[0].value };
      }
      // Check concatenated path like get_template_directory_uri() . '/assets/css/main.css'
      const strings = tks.filter((t) => t.type === 'string').map((t) => t.value);
      const idents = tks.filter((t) => t.type === 'ident' || t.type === 'keyword').map((t) => t.value);
      return {
        type: 'Expression',
        strings,
        idents,
        raw: tks.map((t) => (t.type === 'string' ? `'${t.value}'` : t.value)).join(' '),
      };
    }

    function collectBalancedBraces(context) {
      if (peek()?.value !== '{') return [];
      eat(); // '{'
      const inner = [];
      let depth = 1;
      while (pos < len && depth > 0) {
        const tk = eat();
        if (tk.value === '{') depth++;
        else if (tk.value === '}') {
          depth--;
          if (depth === 0) break;
        }
        inner.push(tk);
      }
      // Scan calls & methods inside the block without executing
      scanBlockInternals(inner, context);
      return inner;
    }

    function scanBlockInternals(innerTokens, context) {
      let k = 0;
      while (k < innerTokens.length) {
        const tk = innerTokens[k];
        const nxt = innerTokens[k + 1];

        // Method declaration inside a class
        if (tk.type === 'keyword' && tk.lower === 'function' && nxt && (nxt.type === 'ident' || nxt.type === 'keyword')) {
          const prev1 = innerTokens[k - 1]?.lower || '';
          const prev2 = innerTokens[k - 2]?.lower || '';
          const vis = ['public', 'private', 'protected'].includes(prev1)
            ? prev1
            : ['public', 'private', 'protected'].includes(prev2)
              ? prev2
              : 'public';
          const isStatic = prev1 === 'static' || prev2 === 'static';
          const fnInfo = { name: nxt.value, visibility: vis, isStatic, line: tk.line, className: context.className || null };
          ast.functions.push(fnInfo);
          if (context.classObj) context.classObj.methods.push(fnInfo);
          k += 2;
          continue;
        }

        // Function call inside block
        if ((tk.type === 'ident' || (tk.type === 'keyword' && tk.lower === 'array')) && nxt && nxt.value === '(') {
          const callee = tk.value.replace(/^\\+/, '');
          const isMethodCall = innerTokens[k - 1]?.value === '->' || innerTokens[k - 1]?.value === '::';
          const argTks = [];
          let j = k + 2;
          let d = 0;
          let cur = [];
          while (j < innerTokens.length) {
            const at = innerTokens[j];
            if (at.value === '(' || at.value === '[') { d++; cur.push(at); }
            else if (at.value === ')' && d === 0) {
              if (cur.length) argTks.push(summarizeExprTokens(cur));
              break;
            } else if (at.value === ')' || at.value === ']') { d = Math.max(0, d - 1); cur.push(at); }
            else if (at.value === ',' && d === 0) { argTks.push(summarizeExprTokens(cur)); cur = []; }
            else cur.push(at);
            j++;
          }
          if (!isMethodCall && callee.toLowerCase() !== 'array') {
            ast.calls.push({
              name: callee,
              args: argTks,
              line: tk.line,
              inClass: context.className || null,
              inFunction: context.funcName || null,
            });
          }
          k += 2;
          continue;
        }
        k++;
      }
    }

    // Handle <?= expr ?> short echo tag directly
    if (isShortEcho && tokens.length) {
      const callTok = tokens[0];
      if (callTok.type === 'ident' && tokens[1]?.value === '(') {
        eat();
        const args = readBalancedArgs();
        const callNode = { type: 'CallExpression', name: callTok.value.replace(/^\\+/, ''), args, line: callTok.line };
        ast.calls.push({ name: callNode.name, args, line: callTok.line, inClass: null, inFunction: null });
        stmts.push({ type: 'EchoStatement', expr: callNode, line: callTok.line });
      } else {
        stmts.push({ type: 'EchoStatement', expr: summarizeExprTokens(tokens), line: callTok.line });
      }
      return stmts;
    }

    while (pos < len) {
      const tk = peek();
      if (!tk) break;

      if (tk.value === ';') {
        eat();
        continue;
      }

      // Namespace
      if (tk.type === 'keyword' && tk.lower === 'namespace') {
        eat();
        const nm = peek()?.value || '';
        if (nm) ast.namespaces.push(nm);
        while (pos < len && peek().value !== ';' && peek().value !== '{') eat();
        if (peek()?.value === ';') eat();
        continue;
      }

      // Class / Interface / Trait declaration
      if (
        tk.type === 'keyword' &&
        (tk.lower === 'class' || tk.lower === 'interface' || tk.lower === 'trait' ||
          ((tk.lower === 'abstract' || tk.lower === 'final') && peek(1)?.lower === 'class'))
      ) {
        if (tk.lower === 'abstract' || tk.lower === 'final') eat();
        const kindTok = eat();
        const nameTok = eat();
        const className = nameTok?.value || 'AnonymousClass';
        const classObj = { name: className, kind: kindTok.lower, line: kindTok.line, methods: [] };
        ast.classes.push(classObj);
        while (pos < len && peek().value !== '{' && peek().value !== ';') eat();
        if (peek()?.value === '{') {
          collectBalancedBraces({ className, classObj });
        }
        stmts.push({ type: 'ClassDeclaration', name: className, line: kindTok.line });
        continue;
      }

      // Standalone Function declaration
      if (tk.type === 'keyword' && tk.lower === 'function' && peek(1) && peek(1).type === 'ident') {
        const fnTok = eat();
        const nameTok = eat();
        const fnInfo = { name: nameTok.value, visibility: 'public', isStatic: false, line: fnTok.line, className: null };
        ast.functions.push(fnInfo);
        if (peek()?.value === '(') readBalancedArgs();
        while (pos < len && peek().value !== '{' && peek().value !== ';') eat();
        if (peek()?.value === '{') {
          collectBalancedBraces({ funcName: nameTok.value });
        }
        stmts.push({ type: 'FunctionDeclaration', name: nameTok.value, line: fnTok.line });
        continue;
      }

      // Include / Require
      if (tk.type === 'keyword' && ['include', 'include_once', 'require', 'require_once'].includes(tk.lower)) {
        const incTok = eat();
        const exprTks = [];
        while (pos < len && peek().value !== ';') exprTks.push(eat());
        if (peek()?.value === ';') eat();
        const summary = summarizeExprTokens(exprTks);
        ast.includes.push({ kind: incTok.lower, target: summary.strings?.[0] || summary.raw, line: incTok.line });
        stmts.push({ type: 'IncludeStatement', kind: incTok.lower, target: summary.strings?.[0] || summary.raw, line: incTok.line });
        continue;
      }

      // Echo / Print statement
      if (tk.type === 'keyword' && (tk.lower === 'echo' || tk.lower === 'print')) {
        const echoTok = eat();
        const exprTks = [];
        while (pos < len && peek().value !== ';') exprTks.push(eat());
        if (peek()?.value === ';') eat();

        // Check for direct function call like: echo esc_html( get_the_title() ); or echo get_template_directory_uri() . '/img.png';
        const innerCalls = [];
        for (let k = 0; k < exprTks.length; k++) {
          if (exprTks[k].type === 'ident' && exprTks[k + 1]?.value === '(') {
            const cname = exprTks[k].value.replace(/^\\+/, '');
            const cArgs = [];
            let j = k + 2, d = 0, cur = [];
            while (j < exprTks.length) {
              if (exprTks[j].value === '(' || exprTks[j].value === '[') { d++; cur.push(exprTks[j]); }
              else if (exprTks[j].value === ')' && d === 0) { if (cur.length) cArgs.push(summarizeExprTokens(cur)); break; }
              else if (exprTks[j].value === ')' || exprTks[j].value === ']') { d = Math.max(0, d - 1); cur.push(exprTks[j]); }
              else if (exprTks[j].value === ',' && d === 0) { cArgs.push(summarizeExprTokens(cur)); cur = []; }
              else cur.push(exprTks[j]);
              j++;
            }
            const callObj = { type: 'CallExpression', name: cname, args: cArgs, line: exprTks[k].line };
            innerCalls.push(callObj);
            ast.calls.push({ name: cname, args: cArgs, line: exprTks[k].line, inClass: null, inFunction: null });
          }
        }
        stmts.push({
          type: 'EchoStatement',
          expr: summarizeExprTokens(exprTks),
          calls: innerCalls,
          line: echoTok.line,
        });
        continue;
      }

      // Control Structures: if / while / foreach / endif / endwhile / endforeach / else
      if (tk.type === 'keyword' && ['if', 'elseif', 'while', 'foreach'].includes(tk.lower)) {
        const kw = eat();
        const condArgs = peek()?.value === '(' ? readBalancedArgs() : [];
        const condRaw = condArgs.map((a) => a.raw).join(', ');
        // Scan calls inside condition (like have_posts())
        const condCalls = condRaw.match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/g) || [];
        for (const cc of condCalls) {
          const nm = cc.replace(/\s*\($/, '');
          ast.calls.push({ name: nm, args: [], line: kw.line, inClass: null, inFunction: null });
        }
        if (peek()?.value === ':') eat();
        if (peek()?.value === '{') eat(); // Keep inline statements flowing cleanly across blocks
        stmts.push({ type: 'ControlStart', kind: kw.lower, condition: condRaw, line: kw.line });
        continue;
      }

      if (tk.type === 'keyword' && ['else', 'endif', 'endwhile', 'endforeach', 'endswitch'].includes(tk.lower)) {
        const kw = eat();
        if (peek()?.value === ':' || peek()?.value === ';') eat();
        stmts.push({ type: 'ControlEnd', kind: kw.lower, line: kw.line });
        continue;
      }

      // Return statement
      if (tk.type === 'keyword' && tk.lower === 'return') {
        const retTok = eat();
        const exprTks = [];
        while (pos < len && peek().value !== ';') exprTks.push(eat());
        if (peek()?.value === ';') eat();
        stmts.push({ type: 'ReturnStatement', expr: summarizeExprTokens(exprTks), line: retTok.line });
        continue;
      }

      // Top-level Function Call statement (e.g. get_header(); the_content(); wp_enqueue_style(...);)
      if (tk.type === 'ident' && peek(1)?.value === '(') {
        const callTok = eat();
        const name = callTok.value.replace(/^\\+/, '');
        const args = readBalancedArgs();
        if (peek()?.value === ';') eat();
        const node = { type: 'CallExpression', name, args, line: callTok.line };
        ast.calls.push({ name, args, line: callTok.line, inClass: null, inFunction: null });
        stmts.push(node);
        continue;
      }

      // Skip other tokens safely (assignments, closing braces, etc.) without emitting them as HTML
      eat();
    }

    return stmts;
  }

  NS.PhpAstParser = {
    splitHtmlAndPhpSegments,
    tokenizePhp,
    parsePhpFile,
  };
})(typeof window !== 'undefined' ? window : globalThis);
