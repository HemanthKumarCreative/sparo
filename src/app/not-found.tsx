export default function NotFound() {
  return (
    <main className="not-found mx-auto grid max-w-xl gap-4 px-6 py-16">
      <p className="eyebrow">CoStride</p>
      <h1>This page isn’t available.</h1>
      <p>Your next journey is still here. Return to CoStride to continue.</p>
      <a className="button" data-emphasis="solid" href="/">
        Open CoStride
      </a>
    </main>
  );
}
