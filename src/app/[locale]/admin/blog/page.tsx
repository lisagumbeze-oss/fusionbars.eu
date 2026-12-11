import BlogAutomationDashboard from '@/components/admin/BlogAutomationDashboard';

export default async function AdminBlogPage({
  params,
}: {
  params: Promise<{ locale: string }> | { locale: string };
}) {
  const resolved = await params;
  return <BlogAutomationDashboard locale={resolved.locale || 'en'} />;
}
