import ProductPhoto from './ProductPhoto';
import StockBadge from './StockBadge';

export default function ProductSummary({ product, caption, stock = false }) {
  if (!product) return null;
  return (
    <div className="product-summary">
      <ProductPhoto product={product} />
      <div className="details">
        <strong>{product.nama_produk_standar}</strong>
        <small>{product.product_id} · {caption || product.lokasi_rak || 'Tanpa rak'}</small>
      </div>
      {stock && <StockBadge product={product} />}
    </div>
  );
}
