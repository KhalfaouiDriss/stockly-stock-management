export type Product = {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  description: string;
  category_id: number;
  supplier_id: number;
  category: string;
  color: string;
  supplier: string;
  cost: string;
  price: string;
  unit: string;
  reorder_point: number;
  quantity: number;
  archived: boolean;
  status: string;
  levels: { locationId: number; quantity: number; name: string }[];
};
export type Location = {
  id: number;
  name: string;
  type: string;
  address: string;
  manager: string;
  item_count: number;
  units: number;
  value: string;
};
export type Supplier = {
  id: number;
  name: string;
  contact: string;
  email: string;
  phone: string;
  lead_time: number;
  product_count: number;
  open_orders: number;
};
export type Movement = {
  id: number;
  product_id: number;
  location_id: number;
  product: string;
  sku: string;
  location: string;
  type: string;
  quantity: number;
  balance: number;
  reason: string;
  reference: string;
  created_at: string;
};
export type OrderItem = {
  id: number;
  product_id: number;
  name: string;
  sku: string;
  quantity: number;
  received: number;
  unit_cost: string;
};
export type Order = {
  id: number;
  number: string;
  supplier_id: number;
  location_id: number;
  supplier: string;
  location: string;
  status: string;
  notes: string;
  total: string;
  units: number;
  received: number;
  items: OrderItem[];
  created_at: string;
};
export type Settings = {
  business_name: string;
  currency_code: string;
  currency_symbol: string;
  low_stock_threshold: number;
  date_format: string;
};
export type Workspace = {
  products: Product[];
  locations: Location[];
  suppliers: Supplier[];
  categories: { id: number; name: string; color: string; value: string }[];
  orders: Order[];
  settings: Settings;
  kpis: { cost_value: string; retail_value: string; units: number };
  recent: Movement[];
};
export type ModalState = {
  type:
    | 'category'
    | 'product'
    | 'productDetail'
    | 'stock'
    | 'transfer'
    | 'supplier'
    | 'location'
    | 'locationDetail'
    | 'order'
    | 'orderDetail'
    | 'command';
  id?: number;
} | null;
