import "@fontsource-variable/anek-latin/wdth.css";
import "@fontsource-variable/anek-devanagari/index.css";
import "@fontsource-variable/anek-tamil/index.css";
import "./theme.css";
import "@namaste/ui/base.css";
import "@namaste/ui/landing.css";
import { ThemeScript } from "@namaste/ui/landing";

export const metadata = {
  title: "NAMASTE codes in ICD-11",
  description: "Match Ayurveda and Siddha terms to ICD-11 in your browser. Your files stay on your computer.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><ThemeScript /></head>
      <body>{children}</body>
    </html>
  );
}
