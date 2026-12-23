const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export async function fetchProducts({ search = '', category = '', page = 1, limit = 24 } = {}) {
  const params = new URLSearchParams();
  params.set('page', String(page));
  params.set('limit', String(limit));
  if (search) params.set('search', search);
  if (category) params.set('category', category);

  const res = await fetch(`${API_BASE_URL}/products?${params.toString()}`, {
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch products (HTTP ${res.status}).`);
  }

  return res.json();
}

export async function fetchProductById(id) {
  const res = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(id)}`, {
    cache: 'no-store',
  });

  if (res.status === 404 || res.status === 400) {
    return null;
  }

  if (!res.ok) {
    throw new Error(`Failed to fetch product (HTTP ${res.status}).`);
  }

  const json = await res.json();
  return json.data || null;
}

export function formatInr(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return `₹${value}`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(num);
}
