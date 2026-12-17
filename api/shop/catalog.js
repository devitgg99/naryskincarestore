import { dbRequest } from '../../server/payway.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed.' });
  try {
    const [products, prices, brands, categories] = await Promise.all([
      dbRequest('products?shop_visible=eq.true&select=id,name_en,name_kh,barcode,image_url,base_price,selling_price,brand_id,category_id,shop_visible,shop_price,shop_supplier_id,shop_description&order=name_en.asc'),
      dbRequest('supplier_prices?select=id,product_id,supplier_id,price,stock_qty,stock_unit'),
      dbRequest('brands?select=id,name&order=name.asc'),
      dbRequest('categories?select=id,name&order=name.asc'),
    ]);
    return res.status(200).json({ products, prices, brands, categories });
  } catch (error) {
    console.error('Shop catalog load error:', error?.message || error);
    return res.status(503).json({ error: 'Shop catalog database is not configured.' });
  }
}
