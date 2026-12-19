import type { AppProps } from "next/app"
import "./welcome.css"

export default function PublicApp({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />
}
