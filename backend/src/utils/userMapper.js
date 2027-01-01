export function toSafeUser(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    employeeCode: row.employee_code,
    fullName: row.full_name,
    email: row.email,
    roleId: Number(row.role_id),
    roleCode: row.role_code,
    roleName: row.role_name,
    department: row.department ?? null,
    jobTitle: row.job_title ?? null,
    phone: row.phone ?? null,
    location: row.location ?? null,
    isActive: Boolean(row.is_active),
    mustChangePassword: Boolean(row.must_change_password),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}
