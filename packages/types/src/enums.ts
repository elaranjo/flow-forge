export type UserRole = 'ROOT' | 'ADMIN' | 'MANAGER' | 'MEMBER' | 'VIEWER';

export type LeadStatus = 'NEW' | 'IN_PROGRESS' | 'CONVERTED' | 'ARCHIVED' | 'REJECTED';

export type DealStatus = 'QUALIFIED' | 'PROPOSAL' | 'NEGOTIATION' | 'WON' | 'LOST';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'BLOCKED' | 'DONE';

export type TenantPlan = 'ESSENTIAL' | 'PRO' | 'ENTERPRISE';

export type TenantStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export type CustomFieldType = 'TEXT' | 'NUMBER' | 'DATE' | 'BOOLEAN' | 'SELECT' | 'MULTISELECT';

export type WorkflowStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

export type WorkflowUserTaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
