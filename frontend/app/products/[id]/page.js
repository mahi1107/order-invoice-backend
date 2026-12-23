import Link from 'next/link';
import { notFound } from 'next/navigation';
import { fetchProductById, formatInr } from '../../../lib/api';

// Server-side rendered product detail page with dynamic SEO metadata & JSON-LD.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  try {
    const product = await fetchProductById(params.id);
    if (!product) {
      return { title: 'Product Not Found' };
    }
    return {
      title: `${product.name} (${product.sku})`,
      description: `${product.description} — HSN ${product.hsnCode}, GST ${Number(product.gstRate)}%, ${formatInr(product.unitPrice)} per ${product.unit}.`,
    };
  } catch {
    return { title: 'Product Details' };
  }
}

export default async function ProductDetailPage({ params }) {
  let product = null;
  let errorMessage = null;

  try {
    product = await fetchProductById(params.id);
  } catch {
    errorMessage =
      'Unable to fetch product details from the backend API. Ensure the API server is running.';
  }

  if (errorMessage) {
    return (
      <section>
        <div className="alert" role="alert">
          <strong>Backend unavailable:</strong> {errorMessage}
        </div>
        <Link href="/products" className="btn btn-outline">
          ← Back to Catalog
        </Link>
      </section>
    );
  }

  if (!product) {
    notFound();
  }

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    sku: product.sku,
    description: product.description,
    category: product.category,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'INR',
      price: Number(product.unitPrice),
      availability:
        product.stockQuantity > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
    },
  };

  return (
    <section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />

      <p style={{ marginBottom: '1rem' }}>
        <Link href="/products">← Back to Wholesale Catalog</Link>
      </p>

      <article className="detail-panel">
        <span className="badge">{product.category}</span>
        <h1 style={{ fontSize: '1.9rem', margin: '0.5rem 0' }}>{product.name}</h1>
        <p className="meta" style={{ marginBottom: '1rem' }}>
          {product.description}
        </p>

        <p className="price" style={{ fontSize: '1.5rem' }}>
          {formatInr(product.unitPrice)}{' '}
          <span className="meta" style={{ fontWeight: 400 }}>
            per {product.unit} (excl. {Number(product.gstRate)}% GST)
          </span>
        </p>

        <table className="specs-table" aria-label="Product specifications">
          <tbody>
            <tr>
              <th>SKU</th>
              <td>{product.sku}</td>
            </tr>
            <tr>
              <th>Fabric Type</th>
              <td>{product.fabricType}</td>
            </tr>
            <tr>
              <th>Color</th>
              <td>{product.color}</td>
            </tr>
            {product.gsm && (
              <tr>
                <th>Fabric Weight (GSM)</th>
                <td>{product.gsm} GSM</td>
              </tr>
            )}
            <tr>
              <th>HSN Code</th>
              <td>{product.hsnCode}</td>
            </tr>
            <tr>
              <th>Applicable GST Rate</th>
              <td>{Number(product.gstRate).toFixed(2)}%</td>
            </tr>
            <tr>
              <th>Available Stock</th>
              <td>
                {product.stockQuantity} {product.unit}
              </td>
            </tr>
            <tr>
              <th>Minimum Order Quantity (MOQ)</th>
              <td>
                {product.minOrderQty} {product.unit}
              </td>
            </tr>
          </tbody>
        </table>
      </article>
    </section>
  );
}
