import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { MeSection, SocialLinks } from "@/components/SiteSections";
import { getPublishedContent } from "@/lib/content-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  description:
    "hi! i'm dylan. i'm studying math and data science at berkeley. i love the world and its beautiful people.",
};

export default async function Home() {
  const content = await getPublishedContent();
  return (
    <SiteShell active="me" footer={<SocialLinks content={content} />}>
      <MeSection content={content} />
    </SiteShell>
  );
}
