import jsep from 'jsep';

type ConditionNode = {
  type: string;
  [key: string]: unknown;
};

const FORBIDDEN_PROPERTIES = new Set(['__proto__', 'prototype', 'constructor']);

export function evaluateConditionExpression(
  expression: string,
  scope: Record<string, unknown>,
): unknown {
  const ast = jsep(expression) as unknown as ConditionNode;
  return evaluateNode(ast, scope);
}

function evaluateNode(node: ConditionNode, scope: Record<string, unknown>): unknown {
  switch (node.type) {
    case 'Literal':
      return node.value;
    case 'Identifier': {
      const name = readString(node.name, 'identifier');
      if (name === 'undefined') return undefined;
      if (!Object.prototype.hasOwnProperty.call(scope, name)) return undefined;
      return scope[name];
    }
    case 'MemberExpression': {
      const target = evaluateNode(readNode(node.object), scope);
      if (target === null || target === undefined) return undefined;

      const propertyNode = readNode(node.property);
      const propertyValue = node.computed === true
        ? evaluateNode(propertyNode, scope)
        : readString(propertyNode.name, 'property');
      const property = typeof propertyValue === 'number' ? String(propertyValue) : propertyValue;
      if (typeof property !== 'string' || FORBIDDEN_PROPERTIES.has(property)) {
        throw new Error('Condition expression contains an invalid property access.');
      }

      if (Array.isArray(target) || typeof target === 'string') {
        if (property === 'length') return target.length;
        if (/^(0|[1-9]\d*)$/.test(property)) return target[Number(property)];
        return undefined;
      }

      if (typeof target !== 'object') return undefined;
      const record = target as Record<string, unknown>;
      return Object.prototype.hasOwnProperty.call(record, property) ? record[property] : undefined;
    }
    case 'UnaryExpression': {
      const argument = evaluateNode(readNode(node.argument), scope);
      if (node.operator === '!') return !argument;
      if (node.operator === '+' && typeof argument === 'number') return argument;
      if (node.operator === '-' && typeof argument === 'number') return -argument;
      throw new Error('Condition expression uses an unsupported unary operator.');
    }
    case 'BinaryExpression':
      return evaluateBinary(node, scope);
    case 'ConditionalExpression':
      return evaluateNode(readNode(node.test), scope)
        ? evaluateNode(readNode(node.consequent), scope)
        : evaluateNode(readNode(node.alternate), scope);
    default:
      throw new Error(`Condition expression node "${node.type}" is not supported.`);
  }
}

function evaluateBinary(node: ConditionNode, scope: Record<string, unknown>): unknown {
  const operator = readString(node.operator, 'operator');
  const left = evaluateNode(readNode(node.left), scope);

  if (operator === '&&') return left && evaluateNode(readNode(node.right), scope);
  if (operator === '||') return left || evaluateNode(readNode(node.right), scope);

  const right = evaluateNode(readNode(node.right), scope);
  switch (operator) {
    case '==':
    case '===':
      return left === right;
    case '!=':
    case '!==':
      return left !== right;
    case '>':
    case '>=':
    case '<':
    case '<=':
      if (typeof left === 'number' && typeof right === 'number') {
        if (operator === '>') return left > right;
        if (operator === '>=') return left >= right;
        if (operator === '<') return left < right;
        return left <= right;
      }
      if (typeof left === 'string' && typeof right === 'string') {
        if (operator === '>') return left > right;
        if (operator === '>=') return left >= right;
        if (operator === '<') return left < right;
        return left <= right;
      }
      return false;
    case '+':
      if (typeof left === 'number' && typeof right === 'number') return left + right;
      if (typeof left === 'string' && typeof right === 'string') return left + right;
      break;
    case '-':
    case '*':
    case '/':
    case '%':
    case '^':
      if (typeof left !== 'number' || typeof right !== 'number') break;
      if (operator === '-') return left - right;
      if (operator === '*') return left * right;
      if (operator === '/') return left / right;
      if (operator === '%') return left % right;
      return left ** right;
  }
  throw new Error(`Condition expression operator "${operator}" is not supported for these values.`);
}

function readNode(value: unknown): ConditionNode {
  if (!value || typeof value !== 'object' || typeof (value as ConditionNode).type !== 'string') {
    throw new Error('Condition expression is malformed.');
  }
  return value as ConditionNode;
}

function readString(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new Error(`Condition expression ${label} is malformed.`);
  return value;
}
