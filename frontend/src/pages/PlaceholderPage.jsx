export default function PlaceholderPage({ title, description }) {
  return (
    <div className="inventory-page">
      <div className="inventory-heading">
        <h1 className="text-2xl sm:text-3xl font-bold text-forest">{title}</h1>
        <p className="text-sm text-muted mt-1">{description}</p>
      </div>
      <section className="inventory-card text-sm text-muted">
        Halaman ini disiapkan pada kerangka navigasi dan akan terhubung setelah modul terkait selesai.
      </section>
    </div>
  );
}
