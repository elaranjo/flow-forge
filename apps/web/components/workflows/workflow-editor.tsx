'use client';

import { useCallback, useMemo, useState, useEffect } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  Handle,
  Position,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
  Panel,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Button, Input, Label } from '@flowforge/ui';
import { Trash2, ChevronDown, ChevronRight, Settings, X, Plus } from 'lucide-react';
import { useI18n } from '@/providers/i18n-provider';
import { NodeEditorModal } from './node-editor-modal-simple';

interface WorkflowEditorProps {
  initialNodes?: any[];
  initialEdges?: any[];
  onNodesChange?: (nodes: any[]) => void;
  onEdgesChange?: (edges: any[]) => void;
  initialVariables?: Record<string, any>;
  onVariablesChange?: (variables: Record<string, any>) => void;
}

type PaletteCategory = 'events' | 'tasks' | 'gateways' | 'intermediate' | 'data';

// BPMN-style node components
const TriggerNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Start Event - Circle */}
      <div className="w-16 h-16 rounded-full border-4 border-green-500 bg-green-50 flex items-center justify-center shadow-lg">
        <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="source" position={Position.Right} className="!bg-green-500" />
    </div>
  );
};

const ActionNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Task - Rounded Rectangle */}
      <div className="w-32 h-20 rounded-lg border-2 border-blue-500 bg-blue-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-blue-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <div className="text-xs font-semibold text-blue-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-blue-500" />
      <Handle type="source" position={Position.Right} className="!bg-blue-500" />
    </div>
  );
};

const ConditionNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Gateway - Diamond */}
      <div className="w-20 h-20 transform rotate-45 border-2 border-yellow-500 bg-yellow-50 shadow-md">
        <div className="absolute inset-0 flex items-center justify-center transform -rotate-45">
          <svg className="w-8 h-8 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-yellow-500" />
      <Handle type="source" position={Position.Right} className="!bg-yellow-500" />
      <Handle type="source" position={Position.Bottom} className="!bg-yellow-500" />
    </div>
  );
};

const DelayNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Timer Event - Circle with clock */}
      <div className="w-16 h-16 rounded-full border-4 border-purple-500 bg-purple-50 flex items-center justify-center shadow-lg">
        <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-purple-500" />
      <Handle type="source" position={Position.Right} className="!bg-purple-500" />
    </div>
  );
};

const WebhookNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Service Task */}
      <div className="w-32 h-20 rounded-lg border-2 border-orange-500 bg-orange-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-orange-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
        </svg>
        <div className="text-xs font-semibold text-orange-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-orange-500" />
      <Handle type="source" position={Position.Right} className="!bg-orange-500" />
    </div>
  );
};

const EmailNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Send Task */}
      <div className="w-32 h-20 rounded-lg border-2 border-pink-500 bg-pink-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-pink-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
        <div className="text-xs font-semibold text-pink-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-pink-500" />
      <Handle type="source" position={Position.Right} className="!bg-pink-500" />
    </div>
  );
};

const NotificationNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN Message Event */}
      <div className="w-16 h-16 rounded-full border-4 border-indigo-500 bg-indigo-50 flex items-center justify-center shadow-lg">
        <svg className="w-8 h-8 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-indigo-500" />
      <Handle type="source" position={Position.Right} className="!bg-indigo-500" />
    </div>
  );
};

// End Events
const EndNode = ({ data }: any) => {
  return (
    <div className="relative">
      {/* BPMN End Event - Circle with thick border */}
      <div className="w-16 h-16 rounded-full border-[6px] border-red-500 bg-red-50 flex items-center justify-center shadow-lg">
        <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-red-500" />
    </div>
  );
};

const ErrorEndNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-16 h-16 rounded-full border-[6px] border-red-600 bg-red-100 flex items-center justify-center shadow-lg">
        <svg className="w-8 h-8 text-red-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-red-600" />
    </div>
  );
};

const TerminateEndNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-16 h-16 rounded-full border-[6px] border-gray-800 bg-gray-900 flex items-center justify-center shadow-lg">
        <div className="w-10 h-10 rounded-full bg-gray-800" />
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-gray-800" />
    </div>
  );
};

// Tasks
const UserTaskNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-32 h-20 rounded-lg border-2 border-cyan-500 bg-cyan-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-cyan-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
        <div className="text-xs font-semibold text-cyan-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-cyan-500" />
      <Handle type="source" position={Position.Right} className="!bg-cyan-500" />
    </div>
  );
};

const ScriptTaskNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-32 h-20 rounded-lg border-2 border-teal-500 bg-teal-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-teal-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
        </svg>
        <div className="text-xs font-semibold text-teal-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-teal-500" />
      <Handle type="source" position={Position.Right} className="!bg-teal-500" />
    </div>
  );
};

const BusinessRuleTaskNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-32 h-20 rounded-lg border-2 border-amber-500 bg-amber-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-amber-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
        </svg>
        <div className="text-xs font-semibold text-amber-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-amber-500" />
      <Handle type="source" position={Position.Right} className="!bg-amber-500" />
    </div>
  );
};

const ManualTaskNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-32 h-20 rounded-lg border-2 border-lime-500 bg-lime-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-lime-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11.5V14m0-2.5v-6a1.5 1.5 0 113 0m-3 6a1.5 1.5 0 00-3 0v2a7.5 7.5 0 0015 0v-5a1.5 1.5 0 00-3 0m-6-3V11m0-5.5v-1a1.5 1.5 0 013 0v1m0 0V11m0-5.5a1.5 1.5 0 013 0v3m0 0V11" />
        </svg>
        <div className="text-xs font-semibold text-lime-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-lime-500" />
      <Handle type="source" position={Position.Right} className="!bg-lime-500" />
    </div>
  );
};

const ReceiveTaskNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-32 h-20 rounded-lg border-2 border-violet-500 bg-violet-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-violet-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 4H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-2m-4-1v8m0 0l3-3m-3 3L9 8m-5 5h2.586a1 1 0 01.707.293l2.414 2.414a1 1 0 00.707.293h3.172a1 1 0 00.707-.293l2.414-2.414a1 1 0 01.707-.293H20" />
        </svg>
        <div className="text-xs font-semibold text-violet-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-violet-500" />
      <Handle type="source" position={Position.Right} className="!bg-violet-500" />
    </div>
  );
};

// Gateways
const ExclusiveGatewayNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-20 h-20 transform rotate-45 border-2 border-yellow-600 bg-yellow-100 shadow-md">
        <div className="absolute inset-0 flex items-center justify-center transform -rotate-45">
          <svg className="w-10 h-10 text-yellow-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-yellow-600" />
      <Handle type="source" position={Position.Right} className="!bg-yellow-600" />
      <Handle type="source" position={Position.Bottom} className="!bg-yellow-600" />
    </div>
  );
};

const ParallelGatewayNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-20 h-20 transform rotate-45 border-2 border-emerald-600 bg-emerald-100 shadow-md">
        <div className="absolute inset-0 flex items-center justify-center transform -rotate-45">
          <svg className="w-10 h-10 text-emerald-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 4v16m8-8H4" />
          </svg>
        </div>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-emerald-600" />
      <Handle type="source" position={Position.Right} className="!bg-emerald-600" />
      <Handle type="source" position={Position.Bottom} className="!bg-emerald-600" />
    </div>
  );
};

const InclusiveGatewayNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-20 h-20 transform rotate-45 border-2 border-sky-600 bg-sky-100 shadow-md">
        <div className="absolute inset-0 flex items-center justify-center transform -rotate-45">
          <div className="w-10 h-10 rounded-full border-4 border-sky-700" />
        </div>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-sky-600" />
      <Handle type="source" position={Position.Right} className="!bg-sky-600" />
      <Handle type="source" position={Position.Bottom} className="!bg-sky-600" />
    </div>
  );
};

const EventBasedGatewayNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-20 h-20 transform rotate-45 border-2 border-fuchsia-600 bg-fuchsia-100 shadow-md">
        <div className="absolute inset-0 flex items-center justify-center transform -rotate-45">
          <svg className="w-8 h-8 text-fuchsia-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        </div>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-fuchsia-600" />
      <Handle type="source" position={Position.Right} className="!bg-fuchsia-600" />
      <Handle type="source" position={Position.Bottom} className="!bg-fuchsia-600" />
    </div>
  );
};

// Sub-Process
const SubProcessNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-40 h-24 rounded-lg border-2 border-slate-500 bg-slate-50 flex flex-col items-center justify-center shadow-md">
        <svg className="w-6 h-6 text-slate-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
        <div className="text-xs font-semibold text-slate-900 text-center px-2">{data.label}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-slate-500" />
      <Handle type="source" position={Position.Right} className="!bg-slate-500" />
    </div>
  );
};

// Data Objects
const DataObjectNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-24 h-28 bg-white border-2 border-gray-400 shadow-md" style={{ clipPath: 'polygon(0 0, 85% 0, 100% 15%, 100% 100%, 0 100%)' }}>
        <div className="absolute top-2 left-2 right-2 bottom-2 flex flex-col items-center justify-center">
          <svg className="w-6 h-6 text-gray-600 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <div className="text-xs font-medium text-gray-700 text-center">{data.label}</div>
        </div>
      </div>
    </div>
  );
};

const DataStoreNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-28 h-24 flex flex-col items-center justify-center">
        <div className="w-full h-6 rounded-t-full border-2 border-gray-500 bg-gray-100" />
        <div className="w-full h-12 border-x-2 border-gray-500 bg-gray-50" />
        <div className="w-full h-6 rounded-b-full border-2 border-t-0 border-gray-500 bg-gray-100" />
        <div className="absolute inset-0 flex items-center justify-center">
          <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
          </svg>
        </div>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
    </div>
  );
};

// Intermediate Events
const TimerIntermediateNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-16 h-16 rounded-full border-4 border-double border-purple-600 bg-purple-50 flex items-center justify-center shadow-lg">
        <svg className="w-7 h-7 text-purple-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-purple-600" />
      <Handle type="source" position={Position.Right} className="!bg-purple-600" />
    </div>
  );
};

const MessageIntermediateNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-16 h-16 rounded-full border-4 border-double border-blue-600 bg-blue-50 flex items-center justify-center shadow-lg">
        <svg className="w-7 h-7 text-blue-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-blue-600" />
      <Handle type="source" position={Position.Right} className="!bg-blue-600" />
    </div>
  );
};

const ErrorIntermediateNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-16 h-16 rounded-full border-4 border-double border-red-600 bg-red-50 flex items-center justify-center shadow-lg">
        <svg className="w-7 h-7 text-red-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      </div>
      <div className="absolute -bottom-6 left-1/2 transform -translate-x-1/2 whitespace-nowrap text-xs font-medium text-brand-foreground font-mono">
        {data.label}
      </div>
      <Handle type="target" position={Position.Left} className="!bg-red-600" />
      <Handle type="source" position={Position.Right} className="!bg-red-600" />
    </div>
  );
};

// Annotation
const AnnotationNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-40 h-24 border-l-2 border-dashed border-gray-400 bg-yellow-50 p-2 shadow-sm">
        <div className="text-xs text-gray-700">{data.label}</div>
      </div>
    </div>
  );
};

const DefaultNode = ({ data }: any) => {
  return (
    <div className="relative">
      <div className="w-32 h-20 rounded-lg border-2 border-gray-500 bg-gray-50 flex flex-col items-center justify-center shadow-md">
        <div className="text-xs font-semibold text-gray-900 text-center px-2">{data.label}</div>
        <div className="text-xs text-gray-500 mt-1">{data.type}</div>
      </div>
      <Handle type="target" position={Position.Left} className="!bg-gray-500" />
      <Handle type="source" position={Position.Right} className="!bg-gray-500" />
    </div>
  );
};

const nodeTypes: NodeTypes = {
  // Valid workflow node types (matching backend schema)
  TRIGGER: TriggerNode,
  ACTION: ActionNode,
  CONDITION: ConditionNode,
  DELAY: DelayNode,
  WEBHOOK: WebhookNode,
  EMAIL: EmailNode,
  NOTIFICATION: NotificationNode,
  
  // End Events (BPMN)
  END: EndNode,
  ERROR_END: ErrorEndNode,
  TERMINATE_END: TerminateEndNode,
  
  // Task types
  USER_TASK: UserTaskNode,
  SCRIPT_TASK: ScriptTaskNode,
  BUSINESS_RULE_TASK: BusinessRuleTaskNode,
  MANUAL_TASK: ManualTaskNode,
  RECEIVE_TASK: ReceiveTaskNode,
  
  // Gateways
  EXCLUSIVE_GATEWAY: ExclusiveGatewayNode,
  PARALLEL_GATEWAY: ParallelGatewayNode,
  INCLUSIVE_GATEWAY: InclusiveGatewayNode,
  EVENT_BASED_GATEWAY: EventBasedGatewayNode,
  
  // Intermediate Events
  TIMER_INTERMEDIATE: TimerIntermediateNode,
  MESSAGE_INTERMEDIATE: MessageIntermediateNode,
  ERROR_INTERMEDIATE: ErrorIntermediateNode,
  
  // Data and Process
  SUB_PROCESS: SubProcessNode,
  DATA_OBJECT: DataObjectNode,
  DATA_STORE: DataStoreNode,
  ANNOTATION: AnnotationNode,
  
  custom: DefaultNode,
};

type NodeTypeKey = keyof typeof nodeTypes;

type PaletteItem = {
  type: NodeTypeKey;
  indicatorClass: string;
  label: string;
};

type PaletteConfig = {
  key: PaletteCategory;
  title: string;
  items: PaletteItem[];
};

export function WorkflowEditor({
  initialNodes = [],
  initialEdges = [],
  onNodesChange,
  onEdgesChange,
  initialVariables = {},
  onVariablesChange,
}: WorkflowEditorProps) {
  const { t, locale } = useI18n();
  const [expandedCategories, setExpandedCategories] = useState<Record<PaletteCategory, boolean>>({
    events: true,
    tasks: false,
    gateways: false,
    intermediate: false,
    data: false,
  });

  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [workflowVariables, setWorkflowVariables] = useState<Record<string, any>>(initialVariables);
  const [showVariablesPanel, setShowVariablesPanel] = useState(false);

  const toggleCategory = (category: PaletteCategory) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const paletteConfig = useMemo<PaletteConfig[]>(
    () => [
      {
        key: 'events',
        title: t('workflows.editor.palette.categories.events'),
        items: [
          {
            type: 'TRIGGER',
            indicatorClass: 'w-2 h-2 rounded-full bg-green-500',
            label: t('workflows.editor.palette.items.start'),
          },
          {
            type: 'END',
            indicatorClass: 'w-2 h-2 rounded-full bg-red-500',
            label: t('workflows.editor.palette.items.end'),
          },
          {
            type: 'ERROR_END',
            indicatorClass: 'w-2 h-2 rounded-full bg-red-600',
            label: t('workflows.editor.palette.items.errorEnd'),
          },
          {
            type: 'TERMINATE_END',
            indicatorClass: 'w-2 h-2 rounded-full bg-gray-800',
            label: t('workflows.editor.palette.items.terminate'),
          },
        ],
      },
      {
        key: 'tasks',
        title: t('workflows.editor.palette.categories.tasks'),
        items: [
          {
            type: 'ACTION',
            indicatorClass: 'w-2 h-2 rounded bg-blue-500',
            label: t('workflows.editor.palette.items.task'),
          },
          {
            type: 'USER_TASK',
            indicatorClass: 'w-2 h-2 rounded bg-cyan-500',
            label: t('workflows.editor.palette.items.userTask'),
          },
          {
            type: 'SCRIPT_TASK',
            indicatorClass: 'w-2 h-2 rounded bg-teal-500',
            label: t('workflows.editor.palette.items.scriptTask'),
          },
          {
            type: 'BUSINESS_RULE_TASK',
            indicatorClass: 'w-2 h-2 rounded bg-amber-500',
            label: t('workflows.editor.palette.items.businessRuleTask'),
          },
          {
            type: 'MANUAL_TASK',
            indicatorClass: 'w-2 h-2 rounded bg-lime-500',
            label: t('workflows.editor.palette.items.manualTask'),
          },
          {
            type: 'RECEIVE_TASK',
            indicatorClass: 'w-2 h-2 rounded bg-violet-500',
            label: t('workflows.editor.palette.items.receiveTask'),
          },
          {
            type: 'WEBHOOK',
            indicatorClass: 'w-2 h-2 rounded bg-orange-500',
            label: t('workflows.editor.palette.items.webhook'),
          },
          {
            type: 'EMAIL',
            indicatorClass: 'w-2 h-2 rounded bg-pink-500',
            label: t('workflows.editor.palette.items.email'),
          },
        ],
      },
      {
        key: 'gateways',
        title: t('workflows.editor.palette.categories.gateways'),
        items: [
          {
            type: 'CONDITION',
            indicatorClass: 'w-2 h-2 rotate-45 bg-yellow-500',
            label: t('workflows.editor.palette.items.condition'),
          },
          {
            type: 'EXCLUSIVE_GATEWAY',
            indicatorClass: 'w-2 h-2 rotate-45 bg-yellow-600',
            label: t('workflows.editor.palette.items.exclusiveGateway'),
          },
          {
            type: 'PARALLEL_GATEWAY',
            indicatorClass: 'w-2 h-2 rotate-45 bg-emerald-600',
            label: t('workflows.editor.palette.items.parallelGateway'),
          },
          {
            type: 'INCLUSIVE_GATEWAY',
            indicatorClass: 'w-2 h-2 rotate-45 bg-sky-600',
            label: t('workflows.editor.palette.items.inclusiveGateway'),
          },
          {
            type: 'EVENT_BASED_GATEWAY',
            indicatorClass: 'w-2 h-2 rotate-45 bg-fuchsia-600',
            label: t('workflows.editor.palette.items.eventBasedGateway'),
          },
        ],
      },
      {
        key: 'intermediate',
        title: t('workflows.editor.palette.categories.intermediate'),
        items: [
          {
            type: 'DELAY',
            indicatorClass: 'w-2 h-2 rounded-full border-2 border-purple-500',
            label: t('workflows.editor.palette.items.timer'),
          },
          {
            type: 'MESSAGE_INTERMEDIATE',
            indicatorClass: 'w-2 h-2 rounded-full border-2 border-blue-600',
            label: t('workflows.editor.palette.items.message'),
          },
          {
            type: 'ERROR_INTERMEDIATE',
            indicatorClass: 'w-2 h-2 rounded-full border-2 border-red-600',
            label: t('workflows.editor.palette.items.error'),
          },
          {
            type: 'NOTIFICATION',
            indicatorClass: 'w-2 h-2 rounded-full border-2 border-indigo-500',
            label: t('workflows.editor.palette.items.notification'),
          },
        ],
      },
      {
        key: 'data',
        title: t('workflows.editor.palette.categories.data'),
        items: [
          {
            type: 'SUB_PROCESS',
            indicatorClass: 'w-2 h-2 rounded bg-slate-500',
            label: t('workflows.editor.palette.items.subProcess'),
          },
          {
            type: 'DATA_OBJECT',
            indicatorClass: 'w-2 h-2 bg-gray-400',
            label: t('workflows.editor.palette.items.dataObject'),
          },
          {
            type: 'DATA_STORE',
            indicatorClass: 'w-2 h-2 rounded-full bg-gray-500',
            label: t('workflows.editor.palette.items.dataStore'),
          },
          {
            type: 'ANNOTATION',
            indicatorClass: 'w-2 h-2 bg-yellow-200 border border-gray-400',
            label: t('workflows.editor.palette.items.annotation'),
          },
        ],
      },
    ],
    [t],
  );

  const translateNodeType = useCallback(
    (type: string) => {
      const key = `workflows.form.nodeTypes.${type}`;
      const label = t(key);
      return label === key ? type : label;
    },
    [t],
  );

  const buildDefaultNodeLabel = useCallback(
    (type: string) => t('workflows.form.defaultNodeName', { type: translateNodeType(type) }),
    [t, translateNodeType],
  );

  const [nodes, setNodes, onNodesChangeInternal] = useNodesState(
    initialNodes.map((node) => ({
      id: node.id,
      type: node.type || 'custom',
      position: node.position || { x: 0, y: 0 },
      data: {
        label: node.name,
        type: node.type,
        ...node,
      },
    }))
  );

  const [edges, setEdges, onEdgesChangeInternal] = useEdgesState(
    initialEdges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      animated: edge.source.includes('trigger'),
    }))
  );

  const [nodeIdCounter, setNodeIdCounter] = useState(
    Math.max(...initialNodes.map((n) => parseInt(n.id.split('-')[1]) || 0), 0) + 1
  );

  // Sync external changes to diagram (when parent updates initialNodes)
  useEffect(() => {
    const externalNodes = initialNodes.map((node) => ({
      id: node.id,
      type: node.type || 'custom',
      position: node.position || { x: 0, y: 0 },
      data: {
        label: node.name,
        type: node.type,
        description: node.description,
        config: node.config,
        ...node,
      },
    }));

    // Only update if there's a real difference
    if (JSON.stringify(externalNodes.map(n => n.id).sort()) !== JSON.stringify(nodes.map(n => n.id).sort())) {
      setNodes(externalNodes);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nodes/setNodes excluded to avoid infinite loop; sync runs only when initialNodes changes
  }, [initialNodes]);

  // Sync changes to parent
  const handleNodesChange = useCallback(
    (changes: any) => {
      onNodesChangeInternal(changes);
      
      // Check if any nodes were removed
      const removedNodes = changes.filter((change: any) => change.type === 'remove');
      
      if (onNodesChange) {
        // If nodes were removed, wait for state to update
        if (removedNodes.length > 0) {
          setTimeout(() => {
            setNodes((currentNodes) => {
              const updatedNodes = currentNodes.map((node) => ({
                id: node.id,
                type: node.data.type || node.type, // Fallback to node.type if data.type is not set
                name: node.data.label,
                description: node.data.description || '',
                position: node.position,
                config: node.data.config || {},
              }));
              onNodesChange(updatedNodes);
              return currentNodes;
            });
          }, 0);
        } else {
          // For other changes, update immediately
          const updatedNodes = nodes.map((node) => ({
            id: node.id,
            type: node.data.type || node.type, // Fallback to node.type if data.type is not set
            name: node.data.label,
            description: node.data.description || '',
            position: node.position,
            config: node.data.config || {},
          }));
          onNodesChange(updatedNodes);
        }
      }
    },
    [nodes, onNodesChange, onNodesChangeInternal, setNodes]
  );

  const handleEdgesChange = useCallback(
    (changes: any) => {
      onEdgesChangeInternal(changes);
      if (onEdgesChange) {
        // Convert React Flow edges back to workflow format
        const updatedEdges = edges.map((edge) => ({
          id: edge.id,
          source: edge.source,
          target: edge.target,
          sourceHandle: edge.sourceHandle || null,
          targetHandle: edge.targetHandle || null,
          label: edge.label,
        }));
        onEdgesChange(updatedEdges);
      }
    },
    [edges, onEdgesChange, onEdgesChangeInternal]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      const newEdge = {
        ...connection,
        id: `edge-${Date.now()}`,
        animated: connection.source?.includes('trigger'),
      };
      setEdges((eds) => addEdge(newEdge, eds));
      
      if (onEdgesChange) {
        const updatedEdges = [...edges, {
          id: newEdge.id,
          source: connection.source!,
          target: connection.target!,
          sourceHandle: connection.sourceHandle || null,
          targetHandle: connection.targetHandle || null,
        }];
        onEdgesChange(updatedEdges);
      }
    },
    [edges, onEdgesChange, setEdges]
  );

  const addNode = (type: NodeTypeKey) => {
    const newNode: Node = {
      id: `${String(type).toLowerCase()}-${nodeIdCounter}`,
      type: String(type),
      position: {
         
        x: Math.random() * 400 + 100,
         
        y: Math.random() * 400 + 100,
      },
      data: {
        label: buildDefaultNodeLabel(String(type)),
        type: String(type),
        config: getDefaultConfig(String(type)),
      },
    };

    setNodes((nds) => [...nds, newNode]);
    setNodeIdCounter((c) => c + 1);

    if (onNodesChange) {
      const updatedNodes = [
        ...nodes,
        {
          id: newNode.id,
          type,
          name: newNode.data.label,
          description: '',
          position: newNode.position,
          config: newNode.data.config,
        },
      ];
      onNodesChange(updatedNodes);
    }
  };

  const getDefaultConfig = (type: string) => {
    switch (type) {
      case 'TRIGGER':
        return { triggerType: 'MANUAL' };
      case 'ACTION':
        return { actionType: 'CREATE_TASK', fields: {} };
      case 'CONDITION':
        return { conditions: [], logic: 'AND' };
      case 'DELAY':
        return { delayType: 'FIXED', duration: 1000, unit: 'SECONDS' };
      case 'WEBHOOK':
        return { url: '', method: 'POST' };
      case 'EMAIL':
        return { to: '', subject: '', body: '' };
      case 'NOTIFICATION':
        return { notificationType: 'IN_APP', recipientType: 'USER', message: '' };
      case 'END':
      case 'ERROR_END':
      case 'TERMINATE_END':
        return {}; // End events don't need specific config
      default:
        return {};
    }
  };

  const clearCanvas = () => {
    setNodes([]);
    setEdges([]);
    if (onNodesChange) onNodesChange([]);
    if (onEdgesChange) onEdgesChange([]);
  };

  const onNodeDoubleClick = useCallback((_event: React.MouseEvent, node: Node) => {
    setSelectedNode(node);
    setIsModalOpen(true);
  }, []);

  const handleNodeSave = useCallback(
    (nodeId: string, updates: any) => {
      setNodes((nds) =>
        nds.map((node) => {
          if (node.id === nodeId) {
            return {
              ...node,
              data: {
                ...node.data,
                ...updates,
              },
            };
          }
          return node;
        })
      );

      // Notify parent of changes
      if (onNodesChange) {
        const updatedNodes = nodes.map((node) => {
          if (node.id === nodeId) {
            return {
              id: node.id,
              type: node.data.type,
              name: updates.label || node.data.label,
              description: updates.description || node.data.description || '',
              position: node.position,
              config: updates.config || node.data.config || {},
            };
          }
          return {
            id: node.id,
            type: node.data.type,
            name: node.data.label,
            description: node.data.description || '',
            position: node.position,
            config: node.data.config || {},
          };
        });
        onNodesChange(updatedNodes);
      }
    },
    [nodes, onNodesChange, setNodes]
  );

  return (
    <div className="h-[600px] border border-brand-border rounded-[3px] bg-brand-surface">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={onConnect}
        onNodeDoubleClick={onNodeDoubleClick}
        nodeTypes={nodeTypes}
        fitView
        attributionPosition="bottom-left"
      >
        <Background gap={16} size={1} />
        <Controls />
        <MiniMap />
        
        <Panel position="top-left" className="bg-brand-surface border border-brand-border p-3 rounded-[3px] shadow-sm max-h-[80vh] overflow-y-auto space-y-2 w-56">
          <div className="text-sm font-bold text-brand-foreground mb-2">
            {t('workflows.editor.palette.title')}
          </div>
          {paletteConfig.map((category) => (
            <div key={category.key}>
              <button
                onClick={() => toggleCategory(category.key)}
                className="w-full flex items-center justify-between text-xs font-semibold text-brand-foreground py-1 px-1 rounded-[2px] hover:bg-brand-surface-muted"
              >
                <span>{category.title}</span>
                {expandedCategories[category.key] ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
              </button>
              {expandedCategories[category.key] && (
                <div className="flex flex-col gap-1 mt-1">
                  {category.items.map((item) => (
                    <Button
                      key={item.type}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => addNode(item.type)}
                      className="justify-start gap-2 text-xs"
                    >
                      <div className={item.indicatorClass} />
                      {item.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          ))}

          <div className="pt-2 border-t border-brand-border space-y-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowVariablesPanel(!showVariablesPanel)}
              className="w-full justify-start gap-2 text-brand-primary text-xs"
            >
              <Settings className="h-3 w-3" />
              {t('workflows.editor.variables.toggle')}
            </Button>
            
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearCanvas}
              className="w-full justify-start gap-2 text-brand-danger text-xs"
            >
              <Trash2 className="h-3 w-3" />
              {t('workflows.editor.clear')}
            </Button>
          </div>
        </Panel>

        <Panel position="top-right" className="bg-brand-surface border border-brand-border p-2 rounded-[3px] shadow-sm">
          <div className="text-xs space-y-1">
            <div className="font-semibold text-brand-foreground">
              {t('workflows.editor.instructionsTitle')}
            </div>
            <div className="text-brand-muted">• {t('workflows.editor.instructions.move')}</div>
            <div className="text-brand-muted">• {t('workflows.editor.instructions.connect')}</div>
            <div className="text-brand-muted">• {t('workflows.editor.instructions.delete')}</div>
          </div>
        </Panel>
      </ReactFlow>

      {/* Variables Panel */}
      {showVariablesPanel && (
        <div className="absolute top-4 left-64 bg-brand-surface rounded-[3px] shadow-xl border border-brand-border w-96 max-h-[calc(100vh-2rem)] overflow-hidden flex flex-col z-50">
          <div className="flex items-center justify-between p-3 border-b border-brand-border bg-brand-surface-muted">
            <h3 className="text-sm font-semibold text-brand-foreground">
              {t('workflows.editor.variables.panelTitle')}
            </h3>
            <button
              onClick={() => setShowVariablesPanel(false)}
              className="text-brand-muted hover:text-brand-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-3 overflow-y-auto flex-1">
            <p className="text-xs text-brand-muted mb-3">
              {t('workflows.editor.variables.description', {
                syntax: locale === 'pt' ? '{{nomeVariavel}}' : '{{variableName}}',
              })}
            </p>

            <div className="space-y-2">
              {Object.entries(workflowVariables).map(([key, value]) => (
                <div key={key} className="flex gap-2 items-start">
                  <div className="flex-1">
                    <Input
                      value={key}
                      onChange={(e: any) => {
                        const newKey = e.target.value;
                        const newVars = { ...workflowVariables };
                        delete newVars[key];
                        newVars[newKey] = value;
                        setWorkflowVariables(newVars);
                        onVariablesChange?.(newVars);
                      }}
                      placeholder={t('workflows.editor.variables.namePlaceholder')}
                      className="text-xs"
                    />
                  </div>
                  <div className="flex-1">
                    <Input
                      value={value}
                      onChange={(e: any) => {
                        const newVars = { ...workflowVariables, [key]: e.target.value };
                        setWorkflowVariables(newVars);
                        onVariablesChange?.(newVars);
                      }}
                      placeholder={t('workflows.editor.variables.valuePlaceholder')}
                      className="text-xs"
                    />
                  </div>
                  <button
                    onClick={() => {
                      const newVars = { ...workflowVariables };
                      delete newVars[key];
                      setWorkflowVariables(newVars);
                      onVariablesChange?.(newVars);
                    }}
                    className="text-red-500 hover:text-red-700 p-1"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const newVars = { ...workflowVariables, [`var${Object.keys(workflowVariables).length + 1}`]: '' };
                setWorkflowVariables(newVars);
                onVariablesChange?.(newVars);
              }}
              className="w-full mt-3 gap-2 text-xs"
            >
              <Plus className="h-3 w-3" />
              {t('workflows.editor.variables.addButton')}
            </Button>
          </div>
        </div>
      )}

      <NodeEditorModal
        key={selectedNode?.id}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        node={selectedNode}
        onSave={handleNodeSave}
        availableVariables={workflowVariables}
      />
    </div>
  );
}
