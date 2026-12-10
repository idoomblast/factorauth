import type { FC } from "hono/jsx";
import { Layout } from "./layout.tsx";
import type { SessionUser } from "../auth.ts";

const IconCopy: FC = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M15.5 6.2V5.5A2.5 2.5 0 0 0 13 3H5.5A2.5 2.5 0 0 0 3 5.5V13a2.5 2.5 0 0 0 2.5 2.5h.7" />
  </svg>
);

export interface SecretViewEntry {
  id: number;
  label: string;
  issuer: string;
  account: string;
  algo: string;
  digits: number;
  period: number;
}

function entryName(entry: SecretViewEntry): string {
  const name = entry.issuer || entry.label || "kunci";
  return entry.account ? `${name} ${entry.account}` : name;
}

export function SecretPage(props: {
  user: SessionUser;
  csrf: string;
  entry: SecretViewEntry;
  /** Grouped base32, or null when the stored row cannot be decrypted. */
  secret: string | null;
  otpauth: string | null;
}) {
  const name = entryName(props.entry);
  return (
    <Layout title={`Secret ${name}`} user={props.user} csrf={props.csrf} active="vault">
      <div class="page-head">
        <div class="page-head-text">
          <h1>{name}</h1>
          <p class="page-sub">
            <span>Secret TOTP</span>
            <span class="page-sub-sep" aria-hidden="true">
              ·
            </span>
            <span>
              {props.entry.algo} · {props.entry.digits} digit · {props.entry.period}s
            </span>
          </p>
        </div>
        <div class="head-actions">
          <a href="/vault" class="btn btn-ghost">
            Kembali ke vault
          </a>
        </div>
      </div>

      {props.secret === null ? (
        <p class="alert alert-error" role="alert">
          Secret kunci ini tidak bisa didekripsi dengan ENCRYPTION_KEY yang sedang dipakai. Entri
          tetap ada, tapi seed-nya harus diisi ulang dari layanan asalnya.
        </p>
      ) : (
        <>
          <p class="alert alert-info">
            Secret ini setara dengan password: siapa pun yang memegangnya bisa membuat kode 2FA.
            Jangan dibagikan, dan tutup halaman ini setelah selesai.
          </p>

          <section class="card stack">
            <label class="field">
              <span>Secret (base32)</span>
              <textarea
                id="secret-value"
                class="mono"
                rows={2}
                readonly
                spellcheck={false}
                autocomplete="off"
                aria-describedby="secret-hint"
              >{props.secret}</textarea>
            </label>
            <div class="row wrap">
              <button type="button" class="btn btn-ghost" data-copy-from="secret-value" data-copy-strip="1">
                <IconCopy />
                Salin secret
              </button>
              {props.otpauth ? (
                <button type="button" class="btn btn-ghost" data-copy-from="otpauth-value">
                  <IconCopy />
                  Salin URI otpauth
                </button>
              ) : null}
            </div>
            <small class="hint" id="secret-hint">
              Spasi hanya untuk memudahkan membaca. Yang disalin selalu tanpa spasi.
            </small>
          </section>

          {props.otpauth ? (
            <section class="card stack">
              <h2>URI otpauth</h2>
              <p class="muted small">
                Tempel ke aplikasi authenticator lain untuk menduplikasi kunci ini.
              </p>
              <label class="field">
                <span>URI</span>
                <textarea
                  id="otpauth-value"
                  class="mono"
                  rows={3}
                  readonly
                  spellcheck={false}
                  autocomplete="off"
                >{props.otpauth}</textarea>
              </label>
            </section>
          ) : null}
        </>
      )}

      <p class="sr-only" id="copy-status" role="status" aria-live="polite"></p>
      <script src="/secret.js" defer></script>
    </Layout>
  );
}
