import Link from 'next/link';
import { fetchProducts, formatInr } from '../../lib/api';

// Server-side rendered on every request for fresh inventory, pricing, and SEO.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Wholesale Fabric Catalog',
  description:
    'Browse Surat wholesale textile products including sarees, georgette, silk, cotton, and embroidered fabrics with live stock, HSN codes, and GST rates.',
};

export default async function ProductsPage({ searchParams }) {
  const search = typeof searchParams?.search === 'string' ? searchParams.search : '';
  const category = typeof searchParams?.category === 'string' ? searchParams.category : '';

  let products = [];
  let errorMessage = null;

  try {
    const response = await fetchProducts({ search, category, limit: 50 });
    products = Array.isArray(response?.data) ? response.data : [];
  } catch (err) {
    errorMessage =
      'Unable to load the live product catalog from the backend API. Ensure the Express API server is running and PostgreSQL is seeded.';
  }

  return (
    <section>
      <h1 style={{ fontSize: '1.85rem', marginBottom: '0.5rem' }}>Wholesale Fabric Catalog</h1>
      <p className="meta" style={{ marginBottom: '1.25rem' }}>
        Server-side rendered product listing with HSN classifications and configurable GST rates.
      </p>

      <form className="filter-bar" method="GET" action="/products">
        <input
          type="text"
          name="search"
          defaultValue={search}
          placeholder="Search fabric, SKU, or type..."
          aria-label="Search products"
        />
        <input
          type="text"
          name="category"
          defaultValue={category}
          placeholder="Filter by category..."
          aria-label="Filter by category"
        />
        <button type="submit" className="btn">
          Filter
        </button>
        {(search || category) && (
          <Link href="/products" className="btn btn-outline">
            Reset
          </Link>
        )}
      </form>

      {errorMessage && (
        <div className="alert" role="alert">
          <strong>Catalog unavailable:</strong> {errorMessage}
        </div>
      )}

      {!errorMessage && products.length === 0 && (
        <div className="card">
          <p className="meta">No active textile products matched your criteria.</p>
        </div>
      )}

      {!errorMessage && products.length > 0 && (
        <div className="grid-3">
          {products.map((product) => (
            <article key={product.id} className="card">
              <span className="badge">{product.category}</span>
              <h2>
                <Link href={`/products/${product.id}`}>{product.name}</Link>
              </h2>
              <p className="meta">
                SKU: {product.sku} · HSN: {product.hsnCode}
              </p>
              <p className="meta">
                {product.fabricType} · {product.color}
                {product.gsm ? ` · ${product.gsm} GSM` : ''}
              </p>
              <p className="price">
                {formatInr(product.unitPrice)}{' '}
                <span className="meta" style={{ fontWeight: 400 }}>
                  / {product.unit} (+{Number(product.gstRate)}% GST)
                </span>
              </p>
              <p className="meta">
                In stock: {product.stockQuantity} {product.unit} (MOQ: {product.minOrderQty})
              </p>
              <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                <Link href={`/products/${product.id}`} className="btn btn-outline">
                  View Details
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
