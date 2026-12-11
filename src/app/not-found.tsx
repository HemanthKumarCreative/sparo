import { BRAND_NAME } from "../components/brand"

export default function NotFound() {
  return (
    <main className="not-found mx-auto grid max-w-xl gap-4 px-6 py-16">
      <p className="eyebrow">{BRAND_NAME}</p>
      <h1>This page isn’t available.</h1>
      <p>
        Your next journey is still here. Return to {BRAND_NAME} to continue.
      </p>
      <a className="button" data-emphasis="solid" href="/">
        Open {BRAND_NAME}
      </a>
    </main>
  )
}
