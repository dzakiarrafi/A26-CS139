import { Heart, Package } from 'lucide-react';
import { formatRupiah } from '../services/productsApi';
import {
  getCatalogCategoryLabel,
  getPublicProductImage,
  getPublicStockLabel,
} from '../utils/catalogAssets';

function getStockClassName(product) {
  const qty = Number(product?.stok_tersedia ?? 0);
  const min = Number(product?.stok_minimum ?? 1);
  if (qty <= 0) return 'is-empty';
  if (qty <= min) return 'is-low';
  return 'is-available';
}

export default function CatalogProductCard({
  product,
  isFavorite,
  onToggleFavorite,
  onOpenProduct,
  variant = 'desktop',
}) {
  const imageSrc = getPublicProductImage(product);
  const categoryLabel = getCatalogCategoryLabel(product.kategori);
  const stockInfo = getPublicStockLabel(product);

  if (variant === 'mobile') {
    return (
      <article className="group rounded-2xl bg-white border border-line/80 p-2.5 shadow-[0_4px_18px_rgba(23,59,38,0.05)] flex flex-col">
        <div className="relative rounded-xl bg-[#F4F6F7] h-36 flex items-center justify-center p-3 overflow-hidden">
          <button
            type="button"
            onClick={() => onToggleFavorite(product.product_id)}
            aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white flex items-center justify-center shadow-xs cursor-pointer z-10"
          >
            <Heart
              className={`w-3.5 h-3.5 ${
                isFavorite ? 'fill-favorite text-favorite' : 'text-forest/70'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenProduct(product)}
            aria-label={`Lihat ${product.nama_produk_standar}`}
            className="w-full h-full flex items-center justify-center cursor-pointer"
          >
            {imageSrc ? (
              <img
                src={imageSrc}
                alt={product.nama_produk_standar}
                className="max-h-28 w-auto object-contain mix-blend-multiply"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-muted/60 gap-1">
                <Package className="w-9 h-9" />
                <span className="text-[10px] font-medium">{product.product_id}</span>
              </div>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenProduct(product)}
          className="pt-2.5 px-1 flex-1 flex flex-col text-left cursor-pointer"
        >
          <p className="text-[11px] text-muted">{categoryLabel}</p>
          <h3 className="text-xs font-bold text-[#182C36] mt-0.5 line-clamp-2 min-h-[2rem]">
            {product.nama_produk_standar}
          </h3>

          <div className="mt-1.5 flex flex-col gap-0.5">
            <span className="text-xs font-bold text-[#182C36]">
              {formatRupiah(product.harga_jual_standar)}
            </span>
            <span className={`text-[10px] font-medium ${stockInfo.tone}`}>
              {stockInfo.text}
            </span>
          </div>
        </button>
      </article>
    );
  }

  const stockClass = getStockClassName(product);

  return (
    <article className="catalog-product-card">
      <div className="catalog-product-photo">
        <button
          type="button"
          onClick={() => onOpenProduct(product)}
          aria-label={`Lihat ${product.nama_produk_standar}`}
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={product.nama_produk_standar}
              className="catalog-product-image"
            />
          ) : (
            <div className="catalog-product-fallback">
              <Package size={44} strokeWidth={1.6} />
              <span>{product.product_id}</span>
            </div>
          )}
        </button>

        <span className="photo-category">{categoryLabel}</span>

        <button
          type="button"
          className={`catalog-heart ${isFavorite ? 'is-saved' : ''}`}
          aria-label={`${isFavorite ? 'Hapus' : 'Simpan'} ${product.nama_produk_standar} ${isFavorite ? 'dari' : 'ke'} favorit`}
          aria-pressed={isFavorite}
          onClick={() => onToggleFavorite(product.product_id)}
        >
          <Heart
            size={18}
            fill={isFavorite ? 'currentColor' : 'none'}
            strokeWidth={2}
          />
        </button>

        <div className="photo-indicators" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>

      <div className="product-card-copy">
        <p>{categoryLabel}</p>
        <h3>
          <button type="button" onClick={() => onOpenProduct(product)}>
            {product.nama_produk_standar}
          </button>
        </h3>
        <div className="product-card-meta">
          <strong>{formatRupiah(product.harga_jual_standar)}</strong>
          <span className={`stock-label ${stockClass}`}>{stockInfo.text}</span>
        </div>
      </div>

      <button
        type="button"
        className="catalog-detail-button"
        onClick={() => onOpenProduct(product)}
      >
        Detail
      </button>
    </article>
  );
}
