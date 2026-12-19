import { notFound } from "next/navigation";
import { Topbar } from "@/components/layout/topbar";
import { StudioSopPanel } from "@/features/studio-sop/studio-sop-panel";
import { QC_PROFILES, profileById } from "@/constants/profiles";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return QC_PROFILES.map((profile) => ({ studio: profile.id }));
}

export default async function StudioSopPage({
  params,
}: {
  params: Promise<{ studio: string }>;
}) {
  const { studio } = await params;
  const known = QC_PROFILES.some((profile) => profile.id === studio);
  if (!known) notFound();
  const profile = profileById(studio);

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <Topbar
        title={`${profile.name} SOP`}
        description={`Studio delivery checks for the ${profile.name} profile.`}
      />
      <StudioSopPanel studioId={profile.id} />
    </div>
  );
}
