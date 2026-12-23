import Link from 'next/link';

export default function Header() {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          Tapti <span>Weave</span> Textiles
        </Link>
        <nav className="nav-links" aria-label="Primary navigation">
          <Link href="/">Home</Link>
          <Link href="/products">Wholesale Catalog</Link>
        </nav>
      </div>
    </header>
  );
}
