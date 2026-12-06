"use client";
import { Fragment, type ReactNode } from "react";
// Provider HTML is untrusted. Render text and safe credit links, never HTML,
// event handlers, images, styles or script URLs.
export function PlaceCredits({ html }: { html: string[] }) {
  if (!html.length || typeof DOMParser === "undefined") return null;
  const render = (node: Node, key: number): ReactNode => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (
      !(node instanceof Element) ||
      ["SCRIPT", "STYLE", "IFRAME", "OBJECT"].includes(node.tagName)
    )
      return null;
    const children = [...node.childNodes].map(render);
    if (node.tagName === "A") {
      try {
        const url = new URL(
          node.getAttribute("href") ?? "",
          "https://api.olamaps.io",
        );
        if (
          ["https:", "http:"].includes(url.protocol) &&
          !url.username &&
          !url.password
        )
          return (
            <a key={key} href={url.href} target="_blank" rel="noreferrer">
              {children}
            </a>
          );
      } catch {
        /* Render the credit as text. */
      }
    }
    return <Fragment key={key}>{children}</Fragment>;
  };
  return (
    <div className="map-credit" aria-label="Place data attribution">
      {html.map((value, index) => (
        <p key={index}>
          {[
            ...new DOMParser().parseFromString(value, "text/html").body
              .childNodes,
          ].map(render)}
        </p>
      ))}
    </div>
  );
}
