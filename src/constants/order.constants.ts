export const ORDER_STATUS = {
  PENDING: "pending", CONFIRMED: "confirmed", PACKED: "packed",
  SHIPPED: "shipped", DELIVERED: "delivered", CANCELLED: "cancelled", REFUNDED: "refunded"
} as const;
export const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: []
};
