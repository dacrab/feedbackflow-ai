"use client";

import { IconButton } from "@/components/ui/ui";

export function LogoutButton({
  className,
  formClassName,
  children,
}: {
  className?: string;
  formClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <form action="/logout" method="POST" className={formClassName}>
      <IconButton type="submit" className={className} title="logout" aria-label="logout">
        {children}
      </IconButton>
    </form>
  );
}
