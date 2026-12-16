export const ROLES = { CUSTOMER: "customer", VENDOR: "vendor", ADMIN: "admin" } as const;
export type Role = typeof ROLES[keyof typeof ROLES];
export const PRODUCT_STATUS = { DRAFT: "draft", ACTIVE: "active", ARCHIVED: "archived" } as const;
