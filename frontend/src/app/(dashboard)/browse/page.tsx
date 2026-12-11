import { BrowseView } from '@/components/browse/BrowseView';

type Props = {
  searchParams?: Promise<{ targetId?: string }>;
};

export default async function BrowsePage({ searchParams }: Props) {
  const params = (await searchParams) ?? {};
  const raw = params.targetId;
  const parsed = raw != null ? Number(raw) : NaN;
  const initialTargetId =
    Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;

  return <BrowseView initialTargetId={initialTargetId} />;
}
