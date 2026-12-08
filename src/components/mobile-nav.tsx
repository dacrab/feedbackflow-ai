"use client";

import { IconLogout } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/logout-button";
import { isNavItemActive, NAV_ITEMS } from "@/components/nav-items";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="border-border bg-background fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t md:hidden">
      {NAV_ITEMS.map((item) => {
        const isActive = isNavItemActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex flex-1 flex-col items-center gap-0.5 py-2 text-xs transition-colors",
              isActive ? "text-foreground" : "text-muted-foreground",
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
      <LogoutButton
        formClassName="flex flex-1"
        className="text-muted-foreground hover:text-foreground flex w-full flex-col items-center gap-0.5 py-2 text-xs transition-colors"
      >
        <IconLogout className="size-4" />
        logout
      </LogoutButton>
    </nav>
  );
}
