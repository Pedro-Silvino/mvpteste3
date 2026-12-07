import type { Metadata } from "next";
import { Hanken_Grotesk, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const serif = Instrument_Serif({ variable: "--font-serif-accent", subsets: ["latin"], weight: "400", style: "italic" });
const mono = JetBrains_Mono({ variable: "--font-mono-label", subsets: ["latin"] });
const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"] });

const description = "Diagnóstico de segurança para pequenas e médias empresas: nota de maturidade e checagem pública do site e do e-mail.";

export const metadata: Metadata = {
  title: "Sentinela — DataDops",
  description,
  openGraph: { title: "Sentinela — DataDops", description, locale: "pt_BR", type: "website", siteName: "Sentinela" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${hanken.variable} ${serif.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-n1 focus:shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-teal-strong"
        >
          Pular para o conteúdo
        </a>
        {children}
      </body>
    </html>
  );
}
