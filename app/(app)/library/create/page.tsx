import { LibraryCreatePage } from "@/components/library-media-pages";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  return <LibraryCreatePage tab={params.tab || "menu"} />;
}
