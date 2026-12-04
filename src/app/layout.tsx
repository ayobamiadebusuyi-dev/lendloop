import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import {
  ClerkProvider,
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import { Leaf } from "lucide-react";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import StoreUser from "@/components/StoreUser";
import AdminLink from "@/components/AdminLink";
import "./globals.css";
import Link from "next/link";
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "LendLoop",
  description: "Borrow what you need. Lend what you don't.",
};

const navLink =
  "text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground";

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ClerkProvider>
          <ConvexClientProvider>
            <StoreUser />
            <header className="border-b border-border bg-card">
              <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
                <nav className="flex items-center gap-5">
                  <Link href="/" className="flex items-center gap-2.5" aria-label="LendLoop home">
                    <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                      <Leaf className="size-5" strokeWidth={2.4} aria-hidden="true" />
                    </span>
                    <span className="text-xl font-bold tracking-tight">LendLoop</span>
                  </Link>
                  <Suspense>
                    <Show when="signed-in">
                      <Link href="/tools" className={navLink}>
                        Tools
                      </Link>
                      <Link href="/requests" className={navLink}>
                        Requests
                      </Link>
                      <AdminLink />
                    </Show>
                  </Suspense>
                </nav>
                <div className="flex items-center gap-3">
                  <Suspense>
                    <Show when="signed-out">
                      <SignInButton mode="modal">
                        <button
                          type="button"
                          className="rounded-full border border-border px-4 py-2 text-sm font-semibold transition-colors hover:bg-muted"
                        >
                          Sign in
                        </button>
                      </SignInButton>
                      <SignUpButton mode="modal">
                        <button
                          type="button"
                          className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                        >
                          Sign up
                        </button>
                      </SignUpButton>
                    </Show>
                    <Show when="signed-in">
                      <UserButton />
                    </Show>
                  </Suspense>
                </div>
              </div>
            </header>
            {children}
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}