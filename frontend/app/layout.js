import './globals.css';
import Header from '../components/Header';
import Footer from '../components/Footer';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Tapti Weave Textiles | Surat Wholesale Fabrics & GST Billing',
    template: '%s | Tapti Weave Textiles',
  },
  description:
    'B2B textile manufacturer based in Surat, Gujarat supplying georgette, silk, cotton, chiffon, and embroidered fabrics with transparent HSN codes and GST-compliant invoicing.',
  keywords: [
    'Surat textile manufacturer',
    'wholesale fabrics Gujarat',
    'GST compliant textile invoice',
    'georgette fabric wholesale',
    'cotton shirting Surat',
    'silk sarees manufacturer',
  ],
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    siteName: 'Tapti Weave Textiles Pvt. Ltd.',
    title: 'Tapti Weave Textiles | Surat Wholesale Fabrics & GST Billing',
    description:
      'Explore wholesale Surat fabrics with HSN classification, configurable GST slabs, and B2B order management.',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <Header />
        <main className="container">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
