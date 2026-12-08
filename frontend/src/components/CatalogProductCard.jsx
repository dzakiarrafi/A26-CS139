import { Link } from 'react-router-dom';
import { Heart, Package } from 'lucide-react';
import { formatRupiah } from '../services/productsApi';
import {
  getCatalogCategoryLabel,
  getPublicProductImage,
  getPublicStockLabel,
} from '../utils/catalogAssets';

export default function CatalogProductCard({ product, isFavorite, onToggleFavorite }) {
  const imageSrc = getPublicProductImage(product);
  const categoryLabel = getCatalogCategoryLabel(product.kategori);
  const stockInfo = getPublicStockLabel(product);

  return (
    <article className="group rounded-2xl sm:rounded-3xl bg-white border border-line/80 p-2.5 sm:p-3.5 shadow-[0_4px_18px_rgba(23,59,38,0.05)] hover:shadow-[0_12px_32px_rgba(23,59,38,0.10)] transition-shadow flex flex-col">
      <div className="relative rounded-xl sm:rounded-2xl bg-[#F4F6F7] h-36 sm:h-52 flex items-center justify-center p-3 sm:p-5 overflow-hidden">
        <span className="hidden sm:inline-block absolute top-3 left-3 px-3 py-1 rounded-full bg-white text-[11px] font-medium text-forest shadow-xs">
          {categoryLabel}
        </span>

        <button
          type="button"
          onClick={() => onToggleFavorite(product.product_id)}
          aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
          className="absolute top-2 right-2 sm:top-3 sm:right-3 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white flex items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer z-10"
        >
          <Heart
            className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
              isFavorite ? 'fill-favorite text-favorite' : 'text-forest/70'
            }`}
          />
        </button>

        <Link
          to={`/products/${product.product_id}`}
          className="w-full h-full flex items-center justify-center"
        >
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={product.nama_produk_standar}
              className="max-h-28 sm:max-h-36 w-auto object-contain mix-blend-multiply group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-muted/60 gap-1">
              <Package className="w-9 h-9 sm:w-12 sm:h-12" />
              <span className="text-[10px] sm:text-[11px] font-medium">{product.product_id}</span>
            </div>
          )}
        </Link>
      </div>

      <Link
        to={`/products/${product.product_id}`}
        className="pt-2.5 sm:pt-3.5 px-1 flex-1 flex flex-col"
      >
        <p className="text-[11px] sm:text-xs text-muted">{categoryLabel}</p>
        <h3 className="text-xs sm:text-sm font-bold text-[#182C36] mt-0.5 line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem]">
          {product.nama_produk_standar}
        </h3>

        <div className="mt-1.5 sm:mt-2 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2">
          <span className="text-xs sm:text-sm font-bold text-[#182C36]">
            {formatRupiah(product.harga_jual_standar)}
          </span>
          <span className={`text-[10px] sm:text-[11px] font-medium ${stockInfo.tone}`}>
            {stockInfo.text}
          </span>
        </div>

        <span className="hidden sm:inline-flex mt-3.5 w-full h-10 rounded-full bg-forest text-white text-xs font-semibold items-center justify-center group-hover:bg-forest-hover transition-colors">
          Detail
        </span>
      </Link>
    </article>
  );
}
