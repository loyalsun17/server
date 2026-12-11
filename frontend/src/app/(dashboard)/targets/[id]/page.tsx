import { TargetDetailView } from '@/components/targets/TargetDetailView';

type Props = {
  params: Promise<{ id: string }>;
};

export default async function TargetDetailPage({ params }: Props) {
  const { id } = await params;
  const targetId = Number(id);
  if (!Number.isFinite(targetId) || targetId <= 0) {
    return <TargetDetailView targetId={0} />;
  }
  return <TargetDetailView targetId={targetId} />;
}
