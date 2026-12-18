"use client";

import { useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@flowforge/ui";
import { Play, Save, AlertCircle, CheckCircle2 } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

interface WorkflowCodeEditorProps {
  initialCode?: string;
  onSave?: (code: string) => void;
  onDeploy?: (code: string) => void;
  readOnly?: boolean;
}

export function WorkflowCodeEditor({
  initialCode = "",
  onSave,
  onDeploy,
  readOnly = false,
}: WorkflowCodeEditorProps) {
  const { t } = useI18n();
  const editorRef = useRef<any>(null);
  const [code, setCode] = useState(initialCode);
  const [errors, setErrors] = useState<string[]>([]);
  const [isValid, setIsValid] = useState(true);

  const handleEditorDidMount = (editor: any, monaco: any) => {
    editorRef.current = editor;

    // Configure TypeScript compiler options
    monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
      target: monaco.languages.typescript.ScriptTarget.ES2020,
      allowNonTsExtensions: true,
      moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
      module: monaco.languages.typescript.ModuleKind.CommonJS,
      noEmit: true,
      esModuleInterop: true,
      jsx: monaco.languages.typescript.JsxEmit.React,
      reactNamespace: "React",
      allowJs: true,
      typeRoots: ["node_modules/@types"],
    });

    // Add workflow DSL type definitions
    monaco.languages.typescript.typescriptDefaults.addExtraLib(
      `
      declare module 'workflow' {
        export interface WorkflowContext {
          leadId?: string;
          dealId?: string;
          taskId?: string;
          tenantId: string;
          userId?: string;
          variables: Record<string, any>;
        }

        export interface WorkflowNode {
          id: string;
          type: 'TRIGGER' | 'ACTION' | 'CONDITION' | 'DELAY' | 'EMAIL' | 'WEBHOOK' | 'END';
          name: string;
          config: any;
          position: { x: number; y: number };
        }

        export interface WorkflowDefinition {
          nodes: WorkflowNode[];
          edges: Array<{ id: string; source: string; target: string; condition?: string }>;
        }

        export function defineWorkflow(definition: WorkflowDefinition): WorkflowDefinition;
        export function trigger(type: string, config: any): WorkflowNode;
        export function action(type: string, config: any): WorkflowNode;
        export function condition(expression: string): WorkflowNode;
        export function delay(duration: number): WorkflowNode;
        export function email(config: { to: string; subject: string; body: string }): WorkflowNode;
        export function webhook(config: { url: string; method: string; body?: any }): WorkflowNode;
      }
      `,
      "workflow.d.ts"
    );
  };

  const handleEditorChange = (value: string | undefined) => {
    if (value !== undefined) {
      setCode(value);
      validateCode(value);
    }
  };

  const validateCode = (codeToValidate: string) => {
    try {
      // Basic syntax validation
      const validationErrors: string[] = [];

      // Check for required workflow structure
      if (!codeToValidate.includes("defineWorkflow")) {
        validationErrors.push("Workflow must use defineWorkflow() function");
      }

      // Check for nodes array
      if (!codeToValidate.includes("nodes:")) {
        validationErrors.push("Workflow must define nodes array");
      }

      // Check for edges array
      if (!codeToValidate.includes("edges:")) {
        validationErrors.push("Workflow must define edges array");
      }

      setErrors(validationErrors);
      setIsValid(validationErrors.length === 0);
    } catch (error) {
      setErrors([error instanceof Error ? error.message : "Unknown validation error"]);
      setIsValid(false);
    }
  };

  const handleSave = () => {
    if (onSave && isValid) {
      onSave(code);
    }
  };

  const handleDeploy = () => {
    if (onDeploy && isValid) {
      onDeploy(code);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-brand-border">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>{t("workflows.codeEditor.title")}</CardTitle>
            <div className="flex items-center gap-2">
              {isValid ? (
                <div className="flex items-center gap-1 text-brand-success text-sm">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{t("workflows.codeEditor.valid")}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 text-brand-danger text-sm">
                  <AlertCircle className="h-4 w-4" />
                  <span>{t("workflows.codeEditor.invalid")}</span>
                </div>
              )}
              {!readOnly && (
                <>
                  <Button variant="outline" size="sm" onClick={handleSave} disabled={!isValid}>
                    <Save className="h-4 w-4 mr-1" />
                    {t("common.actions.save")}
                  </Button>
                  <Button size="sm" onClick={handleDeploy} disabled={!isValid}>
                    <Play className="h-4 w-4 mr-1" />
                    {t("workflows.codeEditor.deploy")}
                  </Button>
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="border border-brand-border rounded-lg overflow-hidden">
            <Editor
              height="600px"
              defaultLanguage="typescript"
              value={code}
              onChange={handleEditorChange}
              onMount={handleEditorDidMount}
              theme="vs-dark"
              options={{
                minimap: { enabled: true },
                fontSize: 14,
                lineNumbers: "on",
                roundedSelection: false,
                scrollBeyondLastLine: false,
                readOnly,
                automaticLayout: true,
                tabSize: 2,
                formatOnPaste: true,
                formatOnType: true,
              }}
            />
          </div>

          {errors.length > 0 && (
            <div className="mt-4 p-4 bg-brand-danger/10 border border-brand-danger/20 rounded-lg">
              <h4 className="text-sm font-medium text-brand-danger mb-2">
                {t("workflows.codeEditor.errors")}
              </h4>
              <ul className="space-y-1">
                {errors.map((error, index) => (
                  <li key={index} className="text-sm text-brand-danger flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                    <span>{error}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
