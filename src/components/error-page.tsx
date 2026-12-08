"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { Button, CenteredState } from "@/components/ui/ui";

export function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error, { extra: { context: "error-boundary" } });
  }, [error]);

  return (
    <CenteredState
      className="min-h-[50vh] p-8"
      title="something went wrong"
      description={
        process.env.NODE_ENV === "development" ? error.message : "an unexpected error occurred"
      }
      action={<Button onClick={reset}>try again</Button>}
    />
  );
}
