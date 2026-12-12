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
import type { useRiderSession } from "../lib/use-rider-session";
import { Button, ConfirmDialog, FormField, Status } from "./ui";
import { BlocksPanel } from "./blocks-panel";
import { TrustSummaryPanel } from "./trust-summary";
import { Disclosure, Icon } from "./workspace-ui";
type Session = ReturnType<typeof useRiderSession>;
const genderLabels: Record<Profile["gender"], string> = {
  UNDISCLOSED: "Prefer not to say",
  WOMAN: "Woman",
  MAN: "Man",
  OTHER: "Another identity",
};
export function ProfileForm({
  profile,
  session,
  onPlan,
}: {
  profile: MyProfile;
  session: Session;
  onPlan: () => void;
}) {
  const [saved, setSaved] = useState(profile),
    [name, setName] = useState(profile.display_name),
    [gender, setGender] = useState(profile.gender);
  const [remote, setRemote] = useState<MyProfile | null>(null),
    [fieldError, setFieldError] = useState("");
  const [feedback, setFeedback] = useState({ text: "", error: false }),
    [busy, setBusy] = useState<"save" | "refresh" | "logout" | null>(null);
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
  async function refresh() {
    if (!canEdit) return;
    const current = start("refresh");
    if (!current) return;
    try {
      await session.refresh();
      if (alive.current)
        setFeedback({ text: "Latest profile checked.", error: false });
    } catch (error) {
      if (alive.current) setFeedback({ text: errorText(error), error: true });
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
      <header className="page-heading">
        <div>
          <p className="eyebrow">Your account</p>
          <h1>Make yourself known.</h1>
          <p className="intro">
            A few details for the people sharing your journey.
          </p>
        </div>
        <Button type="button" onClick={onPlan}>
          Find a shared ride <Icon name="arrow" />
        </Button>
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
            <div className="section-heading">
              <span className="eyebrow">Your profile</span>
              <span className="badge">
                {canEdit ? "Signed in" : "Session needs attention"}
              </span>
            </div>
            <div className="profile-identity">
              <span className="avatar avatar-large" aria-hidden="true">
                {profile.display_name.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <h2>Personal details</h2>
                <p>How co-riders see you</p>
              </div>
            </div>
            {profile.pool_id && (
              <Status>
                You have an active pool. Your membership stays linked when you
                reopen CoStride.
              </Status>
            )}
            <FormField
              id="display-name"
              label="Display name"
              hint="Shown to your co-riders. You can change it later."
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
                aria-describedby="display-name-help"
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldError("");
                  setFeedback({ text: "", error: false });
                }}
              />
            </FormField>
            <fieldset
              disabled={!!busy || !canEdit}
              aria-describedby="gender-help"
            >
              <legend>
                Gender <span className="optional">Optional</span>
              </legend>
              <p id="gender-help" className="field-help">
                Self-declared. Used only to check women-only ride preferences.
              </p>
              <div className="radio-grid">
                {Object.entries(genderLabels).map(([value, label]) => (
                  <label key={value} className="radio-option">
                    <input
                      type="radio"
                      name="gender"
                      value={value}
                      checked={gender === value}
                      onChange={() => {
                        setGender(value as Profile["gender"]);
                        setFeedback({ text: "", error: false });
                      }}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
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
              <span className="save-hint">
                {dirty ? "Unsaved changes" : "Up to date"}
              </span>
            </div>
          </form>
          <div className="feedback-space">
            <Status error={feedback.error}>
              {feedback.text ||
                "Your profile is shared with your pool after you join."}
            </Status>
          </div>
        </section>
        <div className="profile-settings">
          <section className="surface" aria-labelledby="account-sync-title">
            <div className="section-heading">
              <h2 id="account-sync-title">Account</h2>
              <span className="badge" data-shared={profile.contact_shared}>
                {profile.contact_shared ? "Phone verified" : "Phone on file"}
              </span>
            </div>
            <p className="field-help">
              Signed in with a verified phone. Refresh if another device updated
              your profile.
            </p>
            <div className="actions">
              <Button
                type="button"
                emphasis="ghost"
                intent="neutral"
                busy={busy === "refresh"}
                disabled={!!busy || !canEdit}
                onClick={() => void refresh()}
              >
                Refresh profile
              </Button>
            </div>
          </section>
          <Disclosure title="Trust summary">
            <TrustSummaryPanel session={session} active={canEdit} />
          </Disclosure>
          <Disclosure title="Blocked riders">
            <BlocksPanel session={session} active={canEdit} />
          </Disclosure>
          <Disclosure title="Privacy & account deletion">
            <section
              className="privacy-section"
              aria-labelledby="privacy-title"
            >
              <h2 id="privacy-title">Privacy</h2>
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
        <span>
          {canEdit ? "Signed in with your phone" : "Sign in to continue"}
        </span>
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
