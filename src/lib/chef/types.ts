export type ChefTabKey =
  | "dashboard"
  | "queue"
  | "stock"
  | "stock-history"
  | "production-history";

export interface ChefOrderItemOption {
  groupName: string;
  optionName: string;
}

export interface ChefOrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  itemNotes: string | null;
  options: ChefOrderItemOption[];
}

export interface ChefOrder {
  id: string;
  orderNumber: string;
  source: "WEB" | "POS";
  serviceType: "DINE_IN" | "TAKEAWAY";
  status: "CONFIRMED" | "PREPARING" | "READY" | "COMPLETED";
  customerName: string;
  tableNumber: string | null;
  tableName: string | null;
  notes: string | null;
  paymentMethod: string;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  items: ChefOrderItem[];
}

export interface ChefMenuStockItem {
  productId: string;
  productName: string;
  categoryId: string;
  categoryName: string;
  imageUrl: string | null;
  isAvailable: boolean;
  availableQty: number;
  reservedQty: number;
  minThreshold: number;
}

export interface ChefStockMovementItem {
  id: string;
  productId: string;
  productName: string;
  orderId: string | null;
  orderNumber: string | null;
  actorId: string | null;
  actorName: string;
  movementType: string;
  qtyChange: number;
  availableBefore: number;
  availableAfter: number;
  reason: string | null;
  createdAt: string;
}

export interface ChefCategoryItem {
  id: string;
  name: string;
}

export interface ChefMetrics {
  newOrdersCount: number;
  preparingCount: number;
  readyCount: number;
  completedTodayCount: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface ChefDashboardPayload {
  orders: ChefOrder[];
  productionHistory: ChefOrder[];
  products: ChefMenuStockItem[];
  categories: ChefCategoryItem[];
  stockMovements: ChefStockMovementItem[];
  metrics: ChefMetrics;
  dataSource: "mysql" | "memory";
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
