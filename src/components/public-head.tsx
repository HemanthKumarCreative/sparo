import Head from "next/head"
import { outfit, workSans } from "../lib/site-fonts"

const description = "Plan your route, review compatible rides and coordinate a shared cab with Savari."

export function PublicHead({ title, index = false }: { title: string; index?: boolean }) {
  return (
    <Head>
      <title>{title}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
      <meta name="theme-color" content="#08665C" />
      <meta name="description" content={description} />
      <meta name="robots" content={index ? "index, follow" : "noindex, nofollow"} />
      {index && <meta property="og:title" content={title} />}
      {index && <meta property="og:description" content={description} />}
      {index && <meta property="og:type" content="website" />}
      <meta name="application-name" content="Savari" />
      <meta name="apple-mobile-web-app-title" content="Savari" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <link rel="manifest" href="/manifest.webmanifest" />
      <link rel="icon" href="/favicon.ico" />
      <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
      <style>{`:root{--font-outfit:${outfit.style.fontFamily};--font-work-sans:${workSans.style.fontFamily}}`}</style>
    </Head>
  )
}
