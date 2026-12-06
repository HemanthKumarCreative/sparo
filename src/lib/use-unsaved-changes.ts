"use client";
import { useEffect } from "react";

const pending = new Set<symbol>();

export function hasUnsavedChanges() {
  return pending.size > 0;
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const id = Symbol();
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    pending.add(id);
    window.addEventListener("beforeunload", leave);
    return () => {
      pending.delete(id);
      window.removeEventListener("beforeunload", leave);
    };
  }, [dirty]);
}