import { IconArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { Brand } from "@/components/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <div className="animate-fade-in bg-foreground text-background hidden flex-col p-8 lg:flex lg:w-1/2">
        <Brand href="/" logoClassName="invert" className="text-inverse-muted" />

        <p className="text-inverse-subtle m-auto max-w-xs text-sm">
          A calmer way to read your GitHub issues.
        </p>
      </div>

      <main className="animate-fade-in bg-background flex flex-1 flex-col p-8">
        <Link
          href="/"
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1.5 text-sm"
        >
          <IconArrowLeft className="size-3.5" />
          back
        </Link>

        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-sm">
            <div className="mb-8 flex justify-center lg:hidden">
              <Brand href="/" />
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
