import type { Metadata } from "next";
import { SiteShell } from "@/components/SiteShell";
import { MeSection, SocialLinks } from "@/components/SiteSections";
import { getPublishedContent } from "@/lib/content-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  alternates: { canonical: "https://dylnguyen.com/" },
  description:
    "hi! i'm dylan. i'm studying math and data science at berkeley. i love the world and its beautiful people.",
};

export default async function Home() {
  const content = await getPublishedContent();
  return (
    <SiteShell active="me" footer={<SocialLinks content={content} />}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: "Dylan Nguyen",
            url: "https://dylnguyen.com/",
            primaryImageOfPage: "https://dylnguyen.com/star.png",
          }),
        }}
      />
      <MeSection content={content} />
    </SiteShell>
  );
}
