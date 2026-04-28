import { supabase } from './client'

export const rpc = {
  getProducts: (tenantId: string, categoryId?: string) =>
    supabase.rpc('get_products', { p_tenant_id: tenantId, p_category_id: categoryId ?? null }),

  addStock: (tenantId: string, productId: string, qty: number, totalPrice: number) =>
    supabase.rpc('add_stock', { p_tenant_id: tenantId, p_product_id: productId, p_quantity: qty, p_total_price: totalPrice }),

  createOrder: (tenantId: string, channel: string, items: {dish_id: string, quantity: number}[], platformFee = 0) =>
    supabase.rpc('create_order', { p_tenant_id: tenantId, p_channel: channel, p_items: items, p_platform_fee: platformFee }),

  getReports: (tenantId: string, start: string, end: string) =>
    supabase.rpc('get_reports', { p_tenant_id: tenantId, p_start_date: start, p_end_date: end }),
  
  // ... one wrapper per function
}