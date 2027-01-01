export const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  TECHNICIAN: 'TECHNICIAN',
  EMPLOYEE: 'EMPLOYEE',
});

export const ROLE_IDS = Object.freeze({
  [ROLES.ADMIN]: 1,
  [ROLES.TECHNICIAN]: 2,
  [ROLES.EMPLOYEE]: 3,
});

export const ALL_ROLES = Object.freeze(Object.values(ROLES));
