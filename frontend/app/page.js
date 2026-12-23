import Link from 'next/link';

// Statically generated homepage (SSG) for maximum SEO and fast initial load.
export const dynamic = 'force-static';

export const metadata = {
  title: 'Wholesale Textile Manufacturer in Surat, Gujarat',
  description:
    'Direct-from-mill Surat textiles: Banarasi silk, georgette, cotton shirting, linen, denim, and embroidered fabrics with HSN-tagged GST invoicing.',
};

export default function HomePage() {
  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Tapti Weave Textiles Pvt. Ltd.',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Plot No. 42, GIDC Apparel & Textile Park, Sachin',
      addressLocality: 'Surat',
      addressRegion: 'Gujarat',
      postalCode: '394230',
      addressCountry: 'IN',
    },
    description:
      'Fictional demo textile manufacturing company in Surat, Gujarat with GST-compliant B2B order and invoicing.',
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />

      <section className="hero">
        <span className="badge">Surat, Gujarat · B2B Textile Manufacturing</span>
        <h1>Quality Woven Fabrics with GST-Compliant Billing</h1>
        <p>
          Tapti Weave Textiles supplies apparel manufacturers, wholesalers, and boutiques
          across India with sarees, dress materials, shirting fabrics, and synthetic weaves—backed
          by transparent HSN codes, CGST/SGST/IGST calculations, and streamlined order tracking.
        </p>
        <Link href="/products" className="btn">
          Browse Wholesale Catalog →
        </Link>
      </section>

      <section className="grid-3" aria-label="Key capabilities">
        <article className="card">
          <h2>Intra-State &amp; Inter-State GST</h2>
          <p className="meta">
            Automatic split between CGST + SGST for Gujarat buyers (State Code 24) and
            IGST for inter-state shipments across India. Per-product GST rates and HSN codes.
          </p>
        </article>
        <article className="card">
          <h2>Tracked Order Lifecycle</h2>
          <p className="meta">
            Every order moves through a validated state machine from PENDING to CONFIRMED,
            PROCESSING, SHIPPED, and DELIVERED with full audit history.
          </p>
        </article>
        <article className="card">
          <h2>Sequential Tax Invoices</h2>
          <p className="meta">
            Permanent, immutable GST invoice snapshots with concurrency-safe financial-year
            numbering and integrated full/partial refund workflows.
          </p>
        </article>
      </section>
    </>
  );
}
