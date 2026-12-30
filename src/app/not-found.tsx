import { BrandMark, BRAND_NAME } from "../components/brand"

export default function NotFound() {
  return (
    <main className="not-found">
      <p className="public-brand"><BrandMark /> {BRAND_NAME}</p>
      <h1>This page isn’t available.</h1>
      <p>Check the link or return to Savari home.</p>
      <a className="site-button site-button-primary" href="/welcome">Go to home</a>
    </main>
  )
}
