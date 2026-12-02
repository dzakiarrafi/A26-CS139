import { Package } from 'lucide-react';

const photoIds = new Set(['001', '002', '003', '004', '005', '006', '009', '011', '016', '018'].map((id) => `PRD-${id}`));

export default function ProductPhoto({ product }) {
  const file = `/inventory/${product.product_id}.png`;
  const source = product.image_url || (photoIds.has(product.product_id) && file);
  return (
    <div className="product-photo">
      {source ? <img src={source} alt="" /> : <Package size={18} aria-hidden="true" />}
    </div>
  );
}
