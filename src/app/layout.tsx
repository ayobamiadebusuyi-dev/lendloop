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

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ClerkProvider>
          <ConvexClientProvider>
            <StoreUser />
            <header className="flex items-center justify-between border-b px-6 py-3">
              <nav className="flex items-center gap-5">
                <Link href="/" className="text-lg font-semibold">
                  LendLoop
                </Link>
                <Suspense>
                  <Show when="signed-in">
                    <Link href="/tools" className="text-sm text-neutral-600 hover:underline">
                      Tools
                    </Link>
                    <Link href="/requests" className="text-sm text-neutral-600 hover:underline">
                      Requests
                    </Link>
                    <AdminLink />
                  </Show>
                </Suspense>
              </nav>
              <div className="flex items-center gap-3">
                <Suspense>
                  <Show when="signed-out">
                    <SignInButton />
                    <SignUpButton />
                  </Show>
                  <Show when="signed-in">
                    <UserButton />
                  </Show>
                </Suspense>
              </div>
            </header>
            {children}
          </ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}