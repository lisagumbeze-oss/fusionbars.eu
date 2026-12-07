import { CatalogService } from '@/lib/catalog';
import WholesaleAdminCenter from '@/components/admin/WholesaleAdminCenter';

export default function AdminWholesalePage() {
  const products = CatalogService.getProducts().map((p) => ({
    slug: p.slug,
    name: p.name,
    categorySlug: p.categorySlug,
  }));
  const categories = CatalogService.getCategories().map((c) => ({
    slug: c.slug,
    name: c.name,
  }));

  return <WholesaleAdminCenter products={products} categories={categories} />;
}
