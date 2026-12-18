import { Injectable } from '@nestjs/common';
import * as ts from 'typescript';

export interface ExtractedWorkflow {
  id: string;
  name?: string;
  trigger: Record<string, unknown>;
}

/**
 * Parses the raw TypeScript source submitted by the CLI/SDK and statically
 * extracts the `createWorkflow({ id, name, trigger, ... })` definition.
 *
 * This is a parse-only operation: the submitted code is NEVER evaluated,
 * compiled or executed server-side (see design decision D3). Only the static
 * parts of the object literal are read. If the call cannot be found or a
 * required field cannot be statically extracted, an error is thrown with a
 * message pointing at what failed.
 */
@Injectable()
export class WorkflowCodeParserService {
  extractWorkflowDefinition(code: string): ExtractedWorkflow {
    const sourceFile = ts.createSourceFile(
      'workflow.ts',
      code,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TS
    );

    const callExpr = this.findCreateWorkflowCall(sourceFile);
    if (!callExpr) {
      throw new Error('No createWorkflow({...}) call found in the submitted code');
    }

    const firstArg = callExpr.arguments[0];
    if (!firstArg || !ts.isObjectLiteralExpression(firstArg)) {
      throw new Error('createWorkflow() must be called with an object literal argument');
    }

    return this.extractObject(firstArg);
  }

  private findCreateWorkflowCall(sourceFile: ts.SourceFile): ts.CallExpression | undefined {
    let found: ts.CallExpression | undefined;

    const visit = (node: ts.Node): void => {
      if (found) {
        return;
      }
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'createWorkflow'
      ) {
        found = node;
        return;
      }
      ts.forEachChild(node, visit);
    };

    visit(sourceFile);
    return found;
  }

  private extractObject(obj: ts.ObjectLiteralExpression): ExtractedWorkflow {
    const result: ExtractedWorkflow = { id: '', trigger: {} };

    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        continue;
      }
      const name = prop.name.getText();
      const value = prop.initializer;

      switch (name) {
        case 'id':
          if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
            result.id = value.text;
          } else {
            throw new Error('createWorkflow "id" must be a string literal');
          }
          break;
        case 'name':
          if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
            result.name = value.text;
          } else {
            throw new Error('createWorkflow "name" must be a string literal');
          }
          break;
        case 'trigger':
          if (ts.isObjectLiteralExpression(value)) {
            result.trigger = this.extractPlainObject(value);
          } else {
            throw new Error('createWorkflow "trigger" must be an object literal');
          }
          break;
        default:
          // `steps` and any other fields are intentionally ignored: they cannot
          // be statically extracted and are not part of the persisted definition.
          break;
      }
    }

    if (!result.id) {
      throw new Error('createWorkflow is missing a static "id" field');
    }

    return result;
  }

  private extractPlainObject(obj: ts.ObjectLiteralExpression): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const prop of obj.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        continue;
      }
      out[prop.name.getText()] = this.extractValue(prop.initializer);
    }
    return out;
  }

  private extractValue(node: ts.Node): unknown {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      return node.text;
    }
    if (ts.isNumericLiteral(node)) {
      return Number(node.text);
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword) {
      return true;
    }
    if (node.kind === ts.SyntaxKind.FalseKeyword) {
      return false;
    }
    if (ts.isObjectLiteralExpression(node)) {
      return this.extractPlainObject(node);
    }
    if (ts.isArrayLiteralExpression(node)) {
      return node.elements.map((el) => this.extractValue(el));
    }
    if (ts.isPropertyAccessExpression(node)) {
      return node.getText();
    }
    if (ts.isIdentifier(node)) {
      return node.text;
    }
    throw new Error(`Unsupported value in trigger: ${node.getText()}`);
  }
}
