"use client";
import { BrandMark, BRAND_NAME } from "../components/brand";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="not-found">
      <p className="public-brand"><BrandMark /> {BRAND_NAME}</p>
      <h1>We couldn’t open this page.</h1>
      <p role="alert">Try again to reload this page.</p>
      <div className="recovery-actions">
        <button className="site-button site-button-primary" type="button" onClick={reset}>Try again</button>
        <a className="site-button site-button-outline" href="/welcome">Go to Savari home</a>
      </div>
    </main>
  );
}
