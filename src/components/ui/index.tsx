"use client";
import { useEffect, useId, useRef, type ComponentPropsWithRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Alert } from "./alert";
import { ShadcnButton } from "./button";
import { Dialog } from "./dialog";
import { Input } from "./input";
import { Label } from "./label";

export { Input };

export function Button({
  busy,
  emphasis = "solid",
  intent = "brand",
  children,
  disabled,
  className,
  ...props
}: ComponentPropsWithRef<"button"> & {
  busy?: boolean;
  emphasis?: "solid" | "outline" | "ghost";
  intent?: "brand" | "neutral" | "danger";
}) {
  return (
    <ShadcnButton
      {...props}
      emphasis={emphasis}
      intent={intent}
      className={cn("button relative min-h-12", className)}
      data-emphasis={emphasis}
      data-intent={intent}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
    >
      <span className="button-label">{children}</span>
      {busy && <span className="spinner" aria-hidden="true" />}
    </ShadcnButton>
  );
}

export function Status({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <Alert
      error={error}
      className="status"
      data-tone={error ? "error" : "info"}
      role={error ? "alert" : "status"}
      aria-live={error ? "assertive" : "polite"}
    >
      {children}
    </Alert>
  );
}

export function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  error?: string;
  children: ReactNode;
}) {
  const help = error || hint
  return (
    <div className="field grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help ? (
        <p
          id={`${id}-help`}
          className="field-help"
          data-error={!!error}
          role={error ? "alert" : undefined}
        >
          {help}
        </p>
      ) : null}
    </div>
  );
}

/** Call after a failed submit, once React can render the field descriptions. */
export function focusFormErrors(root: HTMLElement | null) {
  requestAnimationFrame(() => {
    if (!root?.isConnected) return
    const target = root.querySelector<HTMLElement>(".field-errors")
      ?? root.querySelector<HTMLElement>('[aria-invalid="true"]')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: "nearest", behavior: "instant" })
  })
}

export function FieldErrorSummary({ fields }: {
  fields: { id: string; label: string; error: string | undefined }[]
}) {
  const title = useId()
  const invalid = fields.filter(field => field.error)
  if (invalid.length < 2) return null
  return (
    <section className="field-errors" tabIndex={-1} aria-labelledby={title}>
      <strong id={title}>Check these {invalid.length} fields</strong>
      <ul>
        {invalid.map(({ id, label }) => (
          <li key={id}>
            <a href={`#${id}`} onClick={event => {
              event.preventDefault()
              const input = document.getElementById(id)
              input?.focus({ preventScroll: true })
              input?.scrollIntoView({ block: "center", behavior: "instant" })
            }}>{label}</a>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  busy,
  message,
  title = "Discard changes and sign out?",
  description = "Unsaved profile or trip edits will be lost. Your rides, saved profile and saved trip draft stay in Savari.",
  confirmLabel = "Discard and sign out",
  cancelLabel = "Keep editing",
  children,
  confirmDisabled = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  busy: boolean;
  message: string;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  children?: ReactNode;
  confirmDisabled?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null),
    cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const current = dialog.current!;
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    current.showModal();
    cancel.current?.focus();
    return () => {
      current.close();
      previous?.focus();
    };
  }, [open]);
  return (
    <Dialog
      ref={dialog}
      className="dialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const items = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]',
          ),
        ];
        const first = items[0],
          last = items.at(-1);
        if (!first || !last) {
          event.preventDefault();
          event.currentTarget.focus();
        } else if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === event.currentTarget)
        ) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <h2 id={`${id}-title`}>{title}</h2>
      <p id={`${id}-description`}>{description}</p>
      {children}
      {message && <Status error>{message}</Status>}
      <div className="actions">
        <Button
          ref={cancel}
          emphasis="outline"
          intent="neutral"
          onClick={onClose}
          disabled={busy}
        >
          {cancelLabel}
        </Button>
        <Button
          intent="danger"
          busy={busy}
          disabled={confirmDisabled}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

/** Bottom sheet that requires an explicit Yes / Not-yet answer (no Escape or backdrop dismiss). */
export function BottomSheetQuestion({
  open,
  busy,
  message,
  title,
  description,
  yesLabel = "Yes",
  noLabel = "Not yet",
  yesIntent = "brand",
  onYes,
  onNo,
  children,
}: {
  open: boolean
  busy: boolean
  message?: string
  title: string
  description: string
  yesLabel?: string
  noLabel?: string
  yesIntent?: "brand" | "neutral" | "danger"
  onYes: () => void
  onNo: () => void
  children?: ReactNode
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const yes = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const current = dialog.current
    if (!open || !current) return
    const previous = document.activeElement as HTMLElement | null
    current.showModal()
    yes.current?.focus()
    return () => {
      current.close()
      previous?.focus()
    }
  }, [open])
  return (
    <Dialog
      ref={dialog}
      className="bottom-sheet"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      tabIndex={-1}
      onCancel={(event) => {
        // Mandatory answer: Escape must not dismiss without choosing.
        event.preventDefault()
      }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return
        const items = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]',
          ),
        ]
        const first = items[0]
        const last = items.at(-1)
        if (!first || !last) {
          event.preventDefault()
          event.currentTarget.focus()
        } else if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === event.currentTarget)
        ) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }}
    >
      <div className="bottom-sheet-handle" aria-hidden="true" />
      <h2 id={`${id}-title`}>{title}</h2>
      <p id={`${id}-description`}>{description}</p>
      {children}
      {message ? <Status error>{message}</Status> : null}
      <div className="actions bottom-sheet-actions">
        <Button
          emphasis="outline"
          intent="neutral"
          onClick={onNo}
          disabled={busy}
        >
          {noLabel}
        </Button>
        <Button
          ref={yes}
          intent={yesIntent}
          busy={busy}
          onClick={onYes}
        >
          {yesLabel}
        </Button>
      </div>
    </Dialog>
  )
}
