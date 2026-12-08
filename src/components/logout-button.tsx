"use client";

import { IconButton } from "@/components/ui/ui";

/** Shared by the sidebar and the mobile tab bar so both sign out the same way. */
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
