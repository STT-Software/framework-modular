import { observer } from "mobx-react-lite";
import { useRef, type ReactNode } from "react";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Button } from "@/elements/ui/button";
import { categoryLabel } from "@/modules/businesses";
import { initialsOf } from "../initials";
import { businessSetupStore } from "../stores/businessSetup.store";
import type { ProfileForm } from "../types";

interface FieldProps {
  field: keyof ProfileForm;
  label: ReactNode;
  full?: boolean;
  children: (props: {
    id: string;
    value: string;
    invalid: boolean;
    describedBy: string;
    onChange: (value: string) => void;
  }) => ReactNode;
}

function UploadIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 16V4m-4 4 4-4 4 4M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GlobeMiniIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function CurrencyMiniIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 7v10m2.6-8.2c-.6-.6-1.5-.9-2.6-.9-1.5 0-2.6.7-2.6 1.8 0 1.2 1 1.6 2.6 2s2.7.9 2.7 2.1c0 1.2-1.1 2-2.8 2-1.2 0-2.2-.4-2.8-1"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

const Field = observer(({ field, label, full, children }: FieldProps) => {
  const store = businessSetupStore;
  const id = `no-${field}`;
  const message = store.formErrors[field];
  return (
    <div className={`bs-field${full ? " bs-field-full" : ""}${message ? " has-error" : ""}`}>
      <Label htmlFor={id} className="bs-label">
        {label}
      </Label>
      {children({
        id,
        value: store.form[field],
        invalid: Boolean(message),
        describedBy: `${id}-error`,
        onChange: (value) => store.setField(field, value),
      })}
      <p id={`${id}-error`} className="bs-field-error" hidden={!message}>
        {message}
      </p>
    </div>
  );
});

/**
 * Step 1: Preloaded business identity and contact information, logo upload,
 * regional read-only pills, and direct shortcut to review the business category.
 */
export const DataPanel = observer(
  ({ categoryPath, onOpenCategory }: { categoryPath: string; onOpenCategory: () => void }) => {
    const store = businessSetupStore;
    const state = store.state;
    const fileRef = useRef<HTMLInputElement>(null);

    if (!state) return null;

    const name = store.form.name || state.profile.name;

    return (
      <section className="bs-step-panel" aria-label="Datos del negocio">
        {/* Logo Card */}
        <div className="bs-card bs-logo-card">
          <div className="bs-logo-row">
            <div className="bs-logo-preview">
              {store.logoUrl ? (
                <img src={store.logoUrl} alt="Logo del negocio" />
              ) : (
                <span>{initialsOf(name)}</span>
              )}
            </div>

            <div className="bs-logo-copy">
              <h2>Logo del negocio</h2>
              <p>Se mostrará en tu espacio de trabajo y en las vistas que compartas con clientes.</p>

              <div className="bs-logo-actions">
                <label className="bs-upload-btn" htmlFor="no-logo-file">
                  <UploadIcon />
                  <span>{state.logo ? "Cambiar imagen" : "Subir imagen"}</span>
                </label>
                <input
                  ref={fileRef}
                  className="bs-sr-only"
                  id="no-logo-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={store.saving}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void store.chooseLogo(file);
                  }}
                />

                {state.logo && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="bs-btn-ghost-danger"
                    disabled={store.saving}
                    onClick={() => void store.removeLogo()}
                  >
                    Quitar logo
                  </Button>
                )}
              </div>

              <span className="bs-logo-hint">PNG, JPG o WebP · Hasta 10 MB</span>
            </div>
          </div>

          <p className="bs-field-error" role="status" hidden={!store.logoError}>
            {store.logoError}
          </p>
        </div>

        {/* Business Details Card */}
        <div className="bs-card">
          <div className="bs-card-head">
            <div>
              <h2>Información general y contacto</h2>
              <p>Los módulos comparten estos datos de contacto. La línea de WhatsApp se conecta por separado.</p>
            </div>
            <div className="bs-regional-pills">
              <span className="bs-meta-pill">
                <CurrencyMiniIcon />
                <span>{state.business.currency}</span>
              </span>
              <span className="bs-meta-pill">
                <GlobeMiniIcon />
                <span>{state.business.timezone.replaceAll("_", " ")}</span>
              </span>
            </div>
          </div>

          <div className="bs-fields-grid">
            <Field
              field="name"
              label={
                <>
                  Nombre del negocio <span className="bs-req" aria-hidden="true">*</span>
                </>
              }
            >
              {(p) => (
                <Input
                  id={p.id}
                  value={p.value}
                  autoComplete="organization"
                  maxLength={80}
                  required
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field field="phone" label="Teléfono del negocio">
              {(p) => (
                <Input
                  id={p.id}
                  type="tel"
                  value={p.value}
                  autoComplete="section-business work tel"
                  placeholder="+57 300 123 4567"
                  maxLength={25}
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field field="supportEmail" label="Correo de contacto">
              {(p) => (
                <Input
                  id={p.id}
                  type="email"
                  value={p.value}
                  autoComplete="email"
                  placeholder="contacto@tunegocio.com"
                  maxLength={160}
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field field="address" label="Dirección">
              {(p) => (
                <Input
                  id={p.id}
                  value={p.value}
                  autoComplete="street-address"
                  placeholder="Calle, número y ciudad"
                  maxLength={180}
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field field="legalName" label="Razón social">
              {(p) => (
                <Input
                  id={p.id}
                  value={p.value}
                  maxLength={120}
                  placeholder="Nombre legal de la empresa"
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field field="taxId" label="NIT / ID fiscal">
              {(p) => (
                <Input
                  id={p.id}
                  value={p.value}
                  maxLength={40}
                  placeholder="Ej. 900.123.456-7"
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field
              field="website"
              full
              label={
                <>
                  Sitio web <span className="bs-optional">Opcional</span>
                </>
              }
            >
              {(p) => (
                <Input
                  id={p.id}
                  type="url"
                  value={p.value}
                  autoComplete="url"
                  placeholder="https://tunegocio.com"
                  maxLength={200}
                  error={p.invalid}
                  aria-describedby={p.describedBy}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>

            <Field
              field="description"
              full
              label={
                <>
                  ¿A qué se dedica tu negocio? <span className="bs-optional">Opcional</span>
                </>
              }
            >
              {(p) => (
                <textarea
                  id={p.id}
                  className="bs-textarea"
                  value={p.value}
                  rows={3}
                  maxLength={400}
                  placeholder="Describe brevemente qué ofrece tu negocio."
                  aria-describedby={p.describedBy}
                  aria-invalid={p.invalid || undefined}
                  onChange={(e) => p.onChange(e.target.value)}
                />
              )}
            </Field>
          </div>

          <div className="bs-category-summary">
            <div className="bs-category-summary-copy">
              <span>Categoría registrada</span>
              <strong>{categoryLabel(state.category.id, state.category.other)}</strong>
            </div>
            <a
              href={categoryPath}
              className="bs-inline-link"
              onClick={(event) => {
                event.preventDefault();
                onOpenCategory();
              }}
            >
              Revisar categoría <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>

        <p className="bs-footnote">
          Los campos marcados con <strong className="bs-req">*</strong> son obligatorios. La moneda
          y la zona horaria se administran desde la configuración principal del workspace.
        </p>
      </section>
    );
  },
);
