"use client";
import { createId } from "@/lib/id"
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  displayNameSchema,
  type MyProfile,
  type Profile,
  type ProfileUpdate,
} from "@costride/shared";
import { ApiError, errorText } from "../lib/api";
import {
  hasUnsavedChanges,
  useUnsavedChanges,
} from "../lib/use-unsaved-changes";
import type { RiderSession } from "../lib/use-rider-session";
import { Button, ConfirmDialog, FormField, Status } from "./ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { BlocksPanel } from "./blocks-panel";
import { genderLabels } from "../lib/profile-labels"
import { TrustSummaryPanel } from "./trust-summary";
import { Disclosure } from "./workspace-ui";
type Session = RiderSession;
export function ProfileForm({
  active,
  profile,
  session,
}: {
  active: boolean;
  profile: MyProfile;
  session: Session;
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (active) title.current?.focus({ preventScroll: true })
  }, [active])
  const [saved, setSaved] = useState(profile),
    [name, setName] = useState(profile.display_name),
    [gender, setGender] = useState(profile.gender);
  const [remote, setRemote] = useState<MyProfile | null>(null),
    [fieldError, setFieldError] = useState("");
  const [feedback, setFeedback] = useState({ text: "", error: false }),
    [busy, setBusy] = useState<"save" | "logout" | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false),
    [logoutError, setLogoutError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null),
    inFlight = useRef(false),
    composing = useRef(false),
    alive = useRef(true);
  const request = useRef<AbortController | null>(null),
    pendingSave = useRef<{ body: string; key: string } | null>(null);
  const dirty = name !== saved.display_name || gender !== saved.gender;
  const canEdit = session.state === "ready";
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (profile.profile_version <= saved.profile_version) return;
    if (dirty) setRemote(profile);
    else {
      setSaved(profile);
      setName(profile.display_name);
      setGender(profile.gender);
    }
  }, [profile, saved.profile_version, dirty]);
  useUnsavedChanges(dirty);
  const start = (kind: NonNullable<typeof busy>) => {
    if (inFlight.current) return null;
    inFlight.current = true;
    setBusy(kind);
    setFeedback({ text: "", error: false });
    const next = new AbortController();
    request.current = next;
    return next;
  };
  const finish = () => {
    inFlight.current = false;
    if (alive.current) setBusy(null);
  };
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || !canEdit || remote) return;
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]!.message);
      nameInput.current?.focus();
      return;
    }
    const current = start("save");
    if (!current) return;
    const payload: ProfileUpdate = {
      expectedVersion: saved.profile_version,
      displayName: parsed.data,
      gender,
    };
    const body = JSON.stringify(payload);
    if (pendingSave.current?.body !== body)
      pendingSave.current = { body, key: createId() };
    try {
      const updated = await session.api.save(
        payload,
        pendingSave.current.key,
        current.signal,
      );
      if (!alive.current) return;
      setSaved({ ...saved, ...updated });
      setName(updated.display_name);
      setGender(updated.gender);
      setRemote(null);
      setFieldError("");
      pendingSave.current = null;
      session.publish(updated);
      setFeedback({ text: "Profile saved.", error: false });
    } catch (error) {
      if (!alive.current) return;
      session.fail(error);
      setFeedback({ text: errorText(error), error: true });
      if (
        error instanceof ApiError &&
        error.code === "PROFILE_VERSION_CONFLICT"
      ) {
        try {
          const latest = await session.refresh();
          if (alive.current) setRemote(latest);
        } catch {
          /* The persistent session banner retains recovery. */
        }
      }
    } finally {
      finish();
    }
  }
  async function requestDeletion() {
    const current = start("save");
    if (!current) return;
    try {
      await session.api.requestDeletion(
        {},
        createId(),
        current.signal,
      );
      if (alive.current) setConfirmDelete(false);
      if (alive.current)
        setFeedback({
          text: "Deletion request submitted for operator review.",
          error: false,
        });
    } catch (error) {
      if (alive.current) {
        session.fail(error);
        setFeedback({ text: errorText(error), error: true });
      }
    } finally {
      finish();
    }
  }
  async function signOut() {
    const current = start("logout");
    if (!current) return;
    setLogoutError("");
    try {
      await session.logout(current.signal);
    } catch (error) {
      if (alive.current) {
        const text =
          "Sign-out couldn’t be confirmed. Your session is still open; retry when you’re connected.";
        setLogoutError(text);
        setFeedback({ text, error: true });
        session.fail(error);
      }
    } finally {
      finish();
    }
  }
  return (
    <div className="profile-page">
      <header className="rider-page-heading">
        <p className="eyebrow">Account</p>
        <h1 ref={title} className="rider-page-title" tabIndex={-1}>Your profile</h1>
      </header>
      <div className="profile-layout">
        <section className="profile-editor surface">
          <form
            noValidate
            onSubmit={save}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={() => {
              composing.current = false;
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                (event.nativeEvent.isComposing || composing.current)
              )
                event.preventDefault();
            }}
          >
            <div className="profile-identity">
              <span className="avatar avatar-large" aria-hidden="true">
                {profile.display_name.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <h2>Personal details</h2>
                <p>How co-riders see you</p>
              </div>
            </div>
            <FormField
              id="display-name"
              label="Display name"
              hint=""
              error={fieldError}
            >
              <input
                ref={nameInput}
                id="display-name"
                name="displayName"
                type="text"
                autoComplete="nickname"
                value={name}
                maxLength={128}
                required
                readOnly={!!busy || !canEdit}
                aria-invalid={!!fieldError}
                aria-describedby={fieldError ? "display-name-help" : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldError("");
                  setFeedback({ text: "", error: false });
                }}
              />
            </FormField>
            <FormField id="gender" label="Gender" hint="">
              <Select
                value={gender}
                disabled={!!busy || !canEdit}
                onValueChange={(value) => {
                  setGender(value as Profile["gender"]);
                  setFeedback({ text: "", error: false });
                }}
              >
                <SelectTrigger id="gender">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(genderLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {remote && (
              <div className="conflict">
                <Status error>
                  Your profile changed in another session. Latest saved name:{" "}
                  {remote.display_name}. Gender: {genderLabels[remote.gender]}.
                  Your edits are still in the form.
                </Status>
                <Button
                  type="button"
                  emphasis="outline"
                  disabled={!!busy || !canEdit}
                  onClick={() => {
                    setSaved(remote);
                    setRemote(null);
                    pendingSave.current = null;
                    setFeedback({
                      text: "Latest version reviewed. Save to apply your edits.",
                      error: false,
                    });
                  }}
                >
                  Keep my edits
                </Button>
                <Button
                  type="button"
                  emphasis="ghost"
                  intent="neutral"
                  disabled={!!busy || !canEdit}
                  onClick={() => {
                    setSaved(remote);
                    setName(remote.display_name);
                    setGender(remote.gender);
                    setRemote(null);
                    pendingSave.current = null;
                    setFieldError("");
                    setFeedback({
                      text: "Latest saved profile loaded. Local edits discarded.",
                      error: false,
                    });
                    nameInput.current?.focus();
                  }}
                >
                  Discard edits and use saved
                </Button>
              </div>
            )}
            <div className="actions save-actions">
              <Button
                type="submit"
                busy={busy === "save"}
                disabled={!!busy || !canEdit || !dirty || !!remote}
              >
                Save profile
              </Button>
              {dirty ? <span className="save-hint">Unsaved changes</span> : null}
            </div>
          </form>
          {feedback.text ? (
            <div className="feedback-space">
              <Status error={feedback.error}>{feedback.text}</Status>
            </div>
          ) : null}
        </section>
        <div className="profile-settings">
          <Disclosure title="Trust summary">
            <TrustSummaryPanel session={session} active={active && canEdit} />
          </Disclosure>
          <Disclosure title="Blocked riders">
            <BlocksPanel session={session} active={active && canEdit} />
          </Disclosure>
          <Disclosure title="Privacy & account deletion">
            <section
              className="privacy-section"
              aria-labelledby="privacy-title"
            >
              <h2 id="privacy-title" className="sr-only">Privacy</h2>
              <p className="field-help">
                Request account deletion after you leave any active ride.
                Financial, report and safety records may be retained as
                documented in the privacy policy.
              </p>
              <Button
                type="button"
                intent="danger"
                emphasis="outline"
                disabled={!!busy || !canEdit}
                onClick={() => {
                  setFeedback({ text: "", error: false });
                  setConfirmDelete(true);
                }}
              >
                Request account deletion
              </Button>
            </section>
          </Disclosure>
        </div>
      </div>
      <div className="session-actions">
        <Button
          type="button"
          emphasis="ghost"
          intent="neutral"
          busy={busy === "logout" && !confirmLogout}
          disabled={!!busy}
          onClick={() => {
            if (dirty || hasUnsavedChanges()) setConfirmLogout(true);
            else void signOut();
          }}
        >
          Sign out
        </Button>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void requestDeletion()}
        busy={busy === "save"}
        message={confirmDelete && feedback.error ? feedback.text : ""}
        title="Request account deletion?"
        description="Leave any active ride first. Operators review the request before removing data. Financial, report and safety records may be retained under the privacy policy."
        confirmLabel="Request deletion"
        cancelLabel="Keep my account"
      />
      <ConfirmDialog
        open={confirmLogout}
        onClose={() => {
          setConfirmLogout(false);
          setLogoutError("");
        }}
        onConfirm={() => void signOut()}
        busy={busy === "logout"}
        message={logoutError}
      />
    </div>
  );
}
