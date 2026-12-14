import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "App Router rendering fixture",
  description:
    "Local fixture for observing next build route symbols. Not a production application.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
