import { createHash } from 'node:crypto';
import ts from 'typescript';

const rule = 'https://github.com/ai-meatbags/arch-rules/blob/7071d05cb9c099e42f3923111700401cc0dbfe65/rules/modularity/AP-020.md';
const K = ts.SyntaxKind;
const binary = (node, kind) => ts.isBinaryExpression(node) && node.operatorToken.kind === kind;
const literal = (node, value) => ts.isStringLiteral(node) && node.text === value;
const name = node => ts.isIdentifier(node) ? node.text : undefined;
const path = node => ts.isPropertyAccessExpression(node) ? `${path(node.expression)}.${node.name.text}` : name(node);

function alternatives(node) {
  if (ts.isParenthesizedExpression(node)) return alternatives(node.expression);
  return binary(node, K.BarBarToken) ? [...alternatives(node.left), ...alternatives(node.right)] : [node];
}

function declarations(statements) {
  return statements.filter(ts.isVariableStatement)
    .flatMap(s => [...s.declarationList.declarations]).filter(d => name(d.name) && d.initializer);
}

// Follow the local predicate invoked on the same tool whose package is checked.
function versionGuard(statement, predicates) {
  if (!ts.isIfStatement(statement) || !ts.isReturnStatement(statement.thenStatement)) return;
  const terms = alternatives(statement.expression);
  const provider = terms.find(t => binary(t, K.ExclamationEqualsEqualsToken) &&
    literal(t.right, '@arc-loop/effect-quality') && path(t.left)?.endsWith('.tool.package'));
  if (!provider) return;
  const receipt = name(provider.left.expression.expression);
  if (!receipt) return;
  for (const t of terms) {
    if (!ts.isPrefixUnaryExpression(t) || t.operator !== K.ExclamationToken || !ts.isCallExpression(t.operand)) continue;
    const call = t.operand;
    if (call.arguments.length !== 1 || path(call.arguments[0]) !== `${receipt}.tool.version`) continue;
    const predicate = predicates.find(d => name(d.name) === name(call.expression))?.initializer;
    if (!predicate || !ts.isArrowFunction(predicate) || predicate.parameters.length !== 1) continue;
    // This guard negates the call directly. A Promise is truthy even when it resolves to false.
    if (ts.getModifiers(predicate)?.some(m => m.kind === K.AsyncKeyword)) continue;
    const parameter = name(predicate.parameters[0].name);
    const comparisons = alternatives(predicate.body);
    if (parameter && comparisons.every(c => binary(c, K.EqualsEqualsEqualsToken) &&
      name(c.left) === parameter && ts.isStringLiteral(c.right))) {
      return { receipt, provider, call, predicate, versions: comparisons.map(c => c.right.text) };
    }
  }
}

// Only direct local aliases and a direct returned PASS/FAIL argument are in scope.
function interpretation(statements, receipt) {
  const aliases = new Map();
  for (const s of statements) {
    for (const d of declarations([s])) {
      const p = path(d.initializer);
      if (!p) continue;
      const [base, ...fields] = p.split('.');
      aliases.set(name(d.name), [aliases.get(base) ?? base, ...fields].join('.'));
    }
    if (!ts.isReturnStatement(s) || !s.expression || !ts.isCallExpression(s.expression)) continue;
    const choice = s.expression.arguments[0];
    if (!choice || !ts.isConditionalExpression(choice) || !literal(choice.whenTrue, 'PASS') || !literal(choice.whenFalse, 'FAIL')) continue;
    const test = choice.condition;
    if (!binary(test, K.EqualsEqualsEqualsToken) || !ts.isNumericLiteral(test.right) || test.right.text !== '0') continue;
    if (ts.isPropertyAccessExpression(test.left) && test.left.name.text === 'errors' &&
      aliases.get(name(test.left.expression)) === `${receipt}.response.summary`) return choice;
  }
}

export function inspect({ file, source, role = 'unknown' }) {
  const report = {
    rule, file, role, sha256: createHash('sha256').update(source).digest('hex'),
    scope: 'One supplied TypeScript module and declared role. Local syntax only; no runtime, cross-file or full AP-020 verdict.',
  };
  if (!['application', 'composition', 'adapter', 'history'].includes(role)) return { ...report, status: 'unknown-role' };
  if (role !== 'application') return { ...report, status: 'outside-application' };
  const unit = ts.createSourceFile('input.ts', source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  if (unit.parseDiagnostics.length) return { ...report, status: 'unparsed' };
  function site(node) {
    const { line, character } = unit.getLineAndCharacterOfPosition(node.getStart(unit));
    return { line: line + 1, column: character + 1 };
  }
  const predicates = declarations(unit.statements);
  const findings = [];
  for (const fn of unit.statements.filter(ts.isFunctionDeclaration)) {
    if (!fn.body) continue;
    const body = fn.body.statements;
    for (const [index, statement] of body.entries()) {
      const guard = versionGuard(statement, predicates);
      if (!guard) continue;
      const decision = interpretation(body.slice(index + 1), guard.receipt);
      if (!decision) continue;
      findings.push({
        function: fn.name?.text ?? 'anonymous', provider: site(guard.provider), versionCheck: site(guard.call),
        allowedVersions: guard.versions, versionPolicy: site(guard.predicate), decision: site(decision),
        reason: 'Application restricts @arc-loop/effect-quality versions and maps response.summary.errors === 0 to PASS, otherwise FAIL. Repackaging or changing the diagnostic shape can require use-case edits. Review the adapter boundary.',
      });
    }
  }
  return { ...report, status: findings.length ? 'review' : 'pattern-not-found', findings };
}
