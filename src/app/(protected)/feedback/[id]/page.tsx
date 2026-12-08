import { IconArrowLeft } from "@tabler/icons-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, KeyValue, Muted, SentimentBadge, TopicTag } from "@/components/ui/ui";
import { requireAuth } from "@/lib/api";
import { MAX_SEVERITY } from "@/lib/constants";
import { getFeedbackItem } from "@/lib/services/feedback-service";
import { uuidSchema } from "@/lib/types";
import { formatDateUTC, sevColor } from "@/lib/utils";
import StatusChanger from "./status-changer";

/** Browser-tab length; a long summary is truncated to keep the title usable. */
const TITLE_MAX_LENGTH = 60;

async function loadItem(rawId: string) {
  const userId = await requireAuth();
  const parsed = uuidSchema.safeParse(rawId);
  if (!parsed.success) return null;
  return getFeedbackItem(userId, parsed.data);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = await loadItem(id);
  const summary = item?.analysis?.summary;
  return { title: summary ? summary.slice(0, TITLE_MAX_LENGTH) : "feedback" };
}

export default async function FeedbackDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await loadItem(id);
  if (!item) notFound();

  const a = item.analysis;
  const created = formatDateUTC(item.createdAt);
  const topics = a?.topics ?? [];

  return (
    <div className="space-y-4">
      <Link
        href="/inbox"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs transition-colors"
      >
        <IconArrowLeft className="size-3" />
        back to inbox
      </Link>

      <div className="animate-fade-in grid gap-2 lg:grid-cols-3">
        <div className="space-y-2 lg:col-span-2">
          <Card title="summary">
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-base leading-snug font-medium">{a?.summary || "no summary"}</h1>
              <StatusChanger key={item.id} id={item.id} initial={a?.status ?? "New"} />
            </div>
            <Muted suppressHydrationWarning>{created}</Muted>
            {topics.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {topics.map((t) => (
                  <TopicTag key={t} topic={t} />
                ))}
              </div>
            )}
          </Card>

          <Card title="raw content">
            <pre className="border-border bg-muted/20 text-foreground/80 max-h-96 overflow-auto rounded border p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {item.rawContent || "no content"}
            </pre>
          </Card>
        </div>

        <div className="space-y-2">
          <Card title="analysis">
            {!a ? (
              <Muted>no analysis yet</Muted>
            ) : (
              <dl className="space-y-3">
                <KeyValue label="sentiment">
                  <SentimentBadge sentiment={a.sentiment} />
                </KeyValue>
                <KeyValue label="severity">
                  <span
                    className={`text-2xl leading-none font-medium ${sevColor(a.severityScore)}`}
                  >
                    {a.severityScore}
                    <span className="text-muted-foreground text-sm font-normal">
                      /{MAX_SEVERITY}
                    </span>
                  </span>
                </KeyValue>
              </dl>
            )}
          </Card>

          <Card title="metadata">
            <dl className="space-y-2 text-xs">
              <KeyValue label="id" layout="row">
                <span className="text-muted-foreground font-mono" title={item.id}>
                  {item.id}
                </span>
              </KeyValue>
              <KeyValue label="created" layout="row">
                <Muted suppressHydrationWarning>{created}</Muted>
              </KeyValue>
              <KeyValue label="source" layout="row">
                {item.source}
              </KeyValue>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
