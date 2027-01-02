import { useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { Button, Dialog, ErrorNote, Field, messageOf } from "../ui.tsx";

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    try {
      await api("PUT", "/me/password", { current: form.get("current"), next: form.get("next") });
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <Dialog title="Change password" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Current password">{(id) => <input id={id} name="current" type="password" autoComplete="current-password" required />}</Field>
        <Field label="New password" hint="At least 10 characters. Your other devices are logged out.">
          {(id) => <input id={id} name="next" type="password" autoComplete="new-password" minLength={10} maxLength={72} required />}
        </Field>
        <Button look="main" type="submit" busy={busy}>Change password</Button>
      </form>
    </Dialog>
  );
}
