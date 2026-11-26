import type { Metadata } from "next";
import localFont from "next/font/local";
import { WorkspaceRouter } from "../components/workspace-router";
import "./globals.css";
const inter = localFont({ src: "./fonts/Inter-Variable.ttf", variable: "--font-inter", display: "swap", weight: "100 900" });
const fraunces = localFont({ src: "./fonts/Fraunces-Variable.ttf", variable: "--font-fraunces", display: "swap", weight: "100 900" });
export const metadata: Metadata = {
  title: "Savoir — AI visibility",
  description: "Understand how your brand appears in AI answers.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: `try{var theme=localStorage.getItem('savoir-theme');document.documentElement.classList.toggle('dark',theme==='dark'||(!theme&&matchMedia('(prefers-color-scheme: dark)').matches))}catch{}` }} />
        <WorkspaceRouter>{children}</WorkspaceRouter>
      </body>
    </html>
  );
}
