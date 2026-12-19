import SharedSnapshotViewer from '@/components/SharedSnapshotViewer';

export default async function ShareSnapshotPage({
  params,
}: {
  params: Promise<{ snapshotId: string }>;
}) {
  const { snapshotId } = await params;
  return <SharedSnapshotViewer snapshotId={snapshotId} />;
}
