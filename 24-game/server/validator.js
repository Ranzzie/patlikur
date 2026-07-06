export function validateExpression(expression, dealtCards) {
  // dealtCards is an array of card objects like { suit: 'hearts', value: 'A', id: 'hearts_A' }
  // Only numbers, A, +, -, *, /, (, ) are allowed
  // A can be 1 or 11.
  
  // 1. Validate characters
  const validChars = /^[0-9A+\-*/() ]+$/;
  if (!validChars.test(expression)) return false;

  // 2. Extract numbers from expression
  const tokens = expression.match(/[0-9A]+/g) || [];
  
  // 3. Verify exactly the dealt cards are used, exactly once
  const usedValues = tokens.slice();
  const availableValues = dealtCards.map(c => c.value); // e.g. 'A', '7', '10', '5'

  if (usedValues.length !== availableValues.length) return false;

  const availableCopy = availableValues.slice();
  for (const val of usedValues) {
    const idx = availableCopy.indexOf(val);
    if (idx === -1) return false;
    availableCopy.splice(idx, 1);
  }

  // 4. Evaluate expression
  // Since A can be 1 or 11, we need to test all combinations of A
  let exprVariants = [expression];
  
  // Replace A one by one to create branches
  while (exprVariants.length > 0 && exprVariants[0].includes('A')) {
    const nextVariants = [];
    for (const expr of exprVariants) {
      if (expr.includes('A')) {
        nextVariants.push(expr.replace('A', '1'));
        nextVariants.push(expr.replace('A', '11'));
      } else {
        nextVariants.push(expr);
      }
    }
    exprVariants = nextVariants;
  }

  // 5. Evaluate and check if any equals 24
  for (const expr of exprVariants) {
    try {
      if (evaluate(expr) === 24) return true;
    } catch (e) {
      // syntax error in expression
    }
  }

  return false;
}

// Simple Recursive Descent Parser or Shunting-yard
function evaluate(expr) {
  // Remove spaces
  expr = expr.replace(/\s+/g, '');
  
  function parseExpression(str) {
    // using Function constructor is essentially eval, 
    // but we strictly validated the string above to only contain numbers, +, -, *, /, (, )
    // so it's safe from arbitrary code execution.
    // However, to be 100% safe without eval, let's use a tiny shunting yard evaluator.
    return parseMath(str);
  }
  
  return parseExpression(expr);
}

function parseMath(str) {
  let pos = -1;
  let ch;

  function nextChar() {
    ch = (++pos < str.length) ? str.charAt(pos) : -1;
  }

  function eat(charToEat) {
    while (ch === ' ') nextChar();
    if (ch === charToEat) {
      nextChar();
      return true;
    }
    return false;
  }

  function parse() {
    nextChar();
    const x = parseExpression();
    if (pos < str.length) throw new Error("Unexpected: " + ch);
    return x;
  }

  function parseExpression() {
    let x = parseTerm();
    for (;;) {
      if      (eat('+')) x += parseTerm();
      else if (eat('-')) x -= parseTerm();
      else return x;
    }
  }

  function parseTerm() {
    let x = parseFactor();
    for (;;) {
      if      (eat('*')) x *= parseFactor();
      else if (eat('/')) x /= parseFactor();
      else return x;
    }
  }

  function parseFactor() {
    if (eat('+')) return parseFactor();
    if (eat('-')) return -parseFactor();

    let x;
    let startPos = pos;
    if (eat('(')) {
      x = parseExpression();
      eat(')');
    } else if ((ch >= '0' && ch <= '9') || ch === '.') {
      while ((ch >= '0' && ch <= '9') || ch === '.') nextChar();
      x = parseFloat(str.substring(startPos, pos));
    } else {
      throw new Error("Unexpected: " + ch);
    }
    return x;
  }

  return parse();
}
