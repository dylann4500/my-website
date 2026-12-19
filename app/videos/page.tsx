import { SiteShell } from "@/components/SiteShell";
import { VideosSection } from "@/components/SiteSections";
import { getPublishedContent } from "@/lib/content-server";

export const dynamic = "force-dynamic";

export default async function VideosPage() {
  const content = await getPublishedContent();
  return (
    <SiteShell active="videos" heading="videos">
      <VideosSection videos={content.videos} />
    </SiteShell>
  );
}
