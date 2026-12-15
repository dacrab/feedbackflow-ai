import { IconHome, IconInbox, IconSettings } from "@tabler/icons-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "dashboard", icon: IconHome },
  { href: "/inbox", label: "inbox", icon: IconInbox },
  { href: "/settings", label: "settings", icon: IconSettings },
];

/** A nav item owns its subtree, so /inbox/123 keeps inbox highlighted. */
export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
