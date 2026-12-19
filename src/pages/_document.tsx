import { Head, Html, Main, NextScript } from "next/document"

export default function Document() {
  return (
    <Html lang="en-IN">
      <Head />
      <body className="bg-background font-body text-ink antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
