import "@fontsource/tiro-devanagari-sanskrit/400.css";
import "@fontsource/tiro-tamil/400.css";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import "./theme.css";
import "@namaste/ui/base.css";
import "@namaste/ui/landing.css";
import { ThemeScript } from "@namaste/ui/landing";

export const metadata = { title: "NAMASTE to ICD-11", description: "Match Ayurveda and Siddha terms to ICD-11 without internet" };

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body>{children}</body>
    </html>
  );
}
