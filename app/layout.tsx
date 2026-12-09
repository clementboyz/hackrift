import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AllergyBridge — A clearer conversation about food",
  description:
    "Ask a hawker about one dish, then check together what was confirmed, what is unknown, and what was not answered.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
