import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { APP_NAME } from "@/lib/constants";
import { appUrlEnv } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "AI-powered feedback analysis and insights",
  metadataBase: new URL(appUrlEnv().NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  icons: { icon: "/icon.svg" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Stamped per request by the CSP middleware in src/proxy.ts. Spread only when
  // present: passing `nonce: undefined` would violate exactOptionalPropertyTypes.
  const nonce = (await headers()).get("x-nonce");
  const nonceProp = nonce ? { nonce } : {};

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          {...nonceProp}
        >
          {children}
          <Toaster position="bottom-right" richColors closeButton />
        </ThemeProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
