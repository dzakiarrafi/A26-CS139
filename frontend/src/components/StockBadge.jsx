const statuses = {
  Habis: 'text-red-600 border-red-200',
  Menipis: 'text-amber-700 border-amber-300',
  Tersedia: 'text-green-700 border-green-300',
};

export default function StockBadge({ product }) {
  const qty = Number(product.stok_tersedia);
  const minimum = Number(product.stok_minimum);
  let label = 'Tersedia';
  if (qty === 0) label = 'Habis';
  else if (qty <= minimum) label = 'Menipis';
  label = product.status_stok || label;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-white text-xs border ${statuses[label]}`}>
      <span className="size-1.5 bg-current rounded-full" />{label}
    </span>
  );
}
