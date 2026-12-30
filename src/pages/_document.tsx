import { Head, Html, Main, NextScript } from "next/document"
import { installCaptureScript } from "../lib/pwa-guide"

export default function Document() {
  return (
    <Html lang="en-IN">
      <Head>
        <script dangerouslySetInnerHTML={{ __html: installCaptureScript }} />
      </Head>
      <body className="bg-background font-body text-ink antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  )
}
