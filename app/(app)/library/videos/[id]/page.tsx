import { LibraryVideoPage } from "@/components/library-media-pages";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LibraryVideoPage id={id} />;
}
