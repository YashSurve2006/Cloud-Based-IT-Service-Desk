export const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  TECHNICIAN: 'TECHNICIAN',
  EMPLOYEE: 'EMPLOYEE',
});

export const ROLE_LABELS = Object.freeze({
  ADMIN: 'Administrator',
  TECHNICIAN: 'Technician',
  EMPLOYEE: 'Employee',
});

export const ROLE_HOME_PATHS = Object.freeze({
  ADMIN: '/admin/dashboard',
  TECHNICIAN: '/technician/dashboard',
  EMPLOYEE: '/employee/dashboard',
});

export const ROLE_OPTIONS = [
  { value: ROLES.ADMIN, label: 'Administrator' },
  { value: ROLES.TECHNICIAN, label: 'Technician' },
  { value: ROLES.EMPLOYEE, label: 'Employee' },
];

export const TICKET_STATUSES = Object.freeze({
  OPEN: 'OPEN',
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
  REOPENED: 'REOPENED',
});

export const TICKET_STATUS_LABELS = Object.freeze({
  OPEN: 'Open',
  ASSIGNED: 'Assigned',
  IN_PROGRESS: 'In Progress',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
});

export const TICKET_STATUS_OPTIONS = Object.entries(TICKET_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const TICKET_PRIORITIES = Object.freeze({
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
});

export const TICKET_PRIORITY_LABELS = Object.freeze({
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
});

export const TICKET_PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low', hint: 'Default SLA: 96 hrs — minor convenience issues' },
  { value: 'MEDIUM', label: 'Medium', hint: 'Default SLA: 48 hrs — standard single-user issues' },
  { value: 'HIGH', label: 'High', hint: 'Default SLA: 12 hrs — major work disruption' },
  { value: 'CRITICAL', label: 'Critical', hint: 'Default SLA: 4 hrs — urgent outage or security risk' },
];

export const TICKET_CATEGORY_LABELS = Object.freeze({
  HARDWARE: 'Hardware',
  SOFTWARE: 'Software',
  NETWORK: 'Network',
  ACCESS_ACCOUNT: 'Access & Account',
  EMAIL: 'Email',
  PRINTER_PERIPHERAL: 'Printer & Peripheral',
  SECURITY: 'Security',
  OTHER: 'Other',
});

export const TICKET_CATEGORY_OPTIONS = Object.entries(TICKET_CATEGORY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const TICKET_ACTION_LABELS = Object.freeze({
  CREATED: 'Ticket created',
  UPDATED: 'Details updated',
  ASSIGNED: 'Assigned',
  REASSIGNED: 'Reassigned',
  STATUS_CHANGED: 'Status changed',
  PRIORITY_CHANGED: 'Priority changed',
  COMMENT_ADDED: 'Public reply posted',
  INTERNAL_NOTE_ADDED: 'Internal note added',
  ATTACHMENT_ADDED: 'Attachment uploaded',
  RESOLVED: 'Ticket resolved',
  REOPENED: 'Ticket reopened',
  CLOSED: 'Ticket closed',
});

export const ASSET_CATEGORY_LABELS = Object.freeze({
  LAPTOP: 'Laptop',
  DESKTOP: 'Desktop',
  WORKSTATION: 'Workstation',
  MONITOR: 'Monitor',
  KEYBOARD: 'Keyboard',
  MOUSE: 'Mouse',
  PRINTER: 'Printer',
  SERVER: 'Server',
  NETWORKING: 'Networking Device',
  MOBILE: 'Mobile Device',
  PERIPHERAL: 'Other IT Equipment',
});

export const ASSET_CATEGORY_OPTIONS = Object.entries(ASSET_CATEGORY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const SOFTWARE_CATEGORY_LABELS = Object.freeze({
  OFFICE_SUITE: 'Office Suite',
  PRODUCTIVITY: 'Productivity',
  DESIGN_CAD: 'Design & CAD',
  SECURITY_AV: 'Antivirus & Security',
  VPN: 'VPN Software',
  ENTERPRISE_APP: 'Enterprise App',
  DEV_TOOLS: 'Developer Tools',
  OTHER: 'Other Software',
});

export const SOFTWARE_LICENSE_TYPE_LABELS = Object.freeze({
  PER_USER: 'Per User',
  PER_DEVICE: 'Per Device',
  SUBSCRIPTION: 'Subscription',
  PERPETUAL: 'Perpetual',
  VOLUME: 'Volume License',
  OPEN_SOURCE: 'Open Source',
});

export const MAINTENANCE_TYPE_LABELS = Object.freeze({
  PREVENTIVE: 'Preventive',
  REPAIR: 'Repair',
  UPGRADE: 'Upgrade',
  WARRANTY_CLAIM: 'Warranty Claim',
  INSPECTION: 'Inspection',
  RETIREMENT: 'Retirement',
  TRANSFER: 'Transfer / Handover',
});

export const ASSET_STATUSES = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  ASSIGNED: 'ASSIGNED',
  IN_MAINTENANCE: 'IN_MAINTENANCE',
  RETIRED: 'RETIRED',
  LOST: 'LOST',
});

export const ASSET_STATUS_LABELS = Object.freeze({
  AVAILABLE: 'Available',
  ASSIGNED: 'Assigned',
  IN_MAINTENANCE: 'In Maintenance',
  RETIRED: 'Retired',
  LOST: 'Lost',
});

export const ASSET_STATUS_OPTIONS = Object.entries(ASSET_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const INCIDENT_STATUSES = Object.freeze({
  OPEN: 'OPEN',
  INVESTIGATING: 'INVESTIGATING',
  IDENTIFIED: 'IDENTIFIED',
  MONITORING: 'MONITORING',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
  REOPENED: 'REOPENED',
});

export const INCIDENT_STATUS_LABELS = Object.freeze({
  OPEN: 'Open',
  INVESTIGATING: 'Investigating',
  IDENTIFIED: 'Identified',
  MONITORING: 'Monitoring',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
  REOPENED: 'Reopened',
});

export const INCIDENT_STATUS_OPTIONS = Object.entries(INCIDENT_STATUS_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const INCIDENT_SEVERITY_LABELS = Object.freeze({
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
});

export const INCIDENT_SEVERITY_OPTIONS = Object.entries(INCIDENT_SEVERITY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const INCIDENT_ACTION_LABELS = Object.freeze({
  CREATED: 'Incident reported',
  UPDATED: 'Incident updated',
  ASSIGNED: 'Lead assigned',
  STATUS_CHANGED: 'Status changed',
  SEVERITY_CHANGED: 'Severity changed',
  NOTE_ADDED: 'Investigation note',
  ASSET_LINKED: 'Asset linked',
  ASSET_UNLINKED: 'Asset unlinked',
  RESOLVED: 'Incident resolved',
  REOPENED: 'Incident reopened',
  CLOSED: 'Incident closed',
});
