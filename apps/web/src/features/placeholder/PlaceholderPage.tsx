import { Card } from "../../components/m3/index.js";

export function PlaceholderPage({
  title,
  phase,
  description,
}: {
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <Card variant="filled" className="max-w-2xl p-6 space-y-2">
      <p className="text-xs font-medium uppercase tracking-wider text-primary">{phase}</p>
      <h2 className="text-lg font-medium text-on-surface">{title}</h2>
      <p className="text-sm text-on-surface-variant">{description}</p>
    </Card>
  );
}
