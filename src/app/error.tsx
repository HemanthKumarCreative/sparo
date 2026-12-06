"use client";
import { Button, Status } from "../components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="not-found mx-auto grid max-w-xl gap-4 px-6 py-16">
      <h1>We couldn’t open this page.</h1>
      <Status error>Try again. Your saved profile stays in CoStride.</Status>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
