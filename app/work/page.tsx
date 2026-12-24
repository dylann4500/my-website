import { WorkSectionRail, type WorkSectionId } from "@/components/WorkSectionRail";
import { SiteShell } from "@/components/SiteShell";
import { WorkSection } from "@/components/SiteSections";
import { getPublishedContent } from "@/lib/content-server";

export const dynamic = "force-dynamic";

export default async function WorkPage() {
  const content = await getPublishedContent();
  const sections: WorkSectionId[] = [];
  if (content.experience.length) sections.push("experience");
  if (content.awards.length) sections.push("awards");
  if (content.projects.length) sections.push("projects");

  return (
    <SiteShell active="work" heading="work">
      <WorkSectionRail sections={sections} />
      <WorkSection
        experience={content.experience}
        awards={content.awards}
        projects={content.projects}
      />
    </SiteShell>
  );
}
