import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { ManagerAccessGate } from "@/components/manager-access-gate";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Puestos Almacén",
  description: "Planificación y gestión de puestos de almacén.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ManagerAccessGate>{children}</ManagerAccessGate>
      </body>
    </html>
  );
}
