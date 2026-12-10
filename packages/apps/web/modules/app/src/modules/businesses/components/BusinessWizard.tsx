import { observer } from "mobx-react-lite";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import { initialResponsibility } from "../ownerAccess";
import { comparer } from "mobx";
import { ConfigModal } from "@/components/configuration/ConfigModal";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import { Select } from "@/elements/form/select";
import { Button } from "@/elements/ui/button";
import { BusinessesError, businessesApi } from "../api/businessesApi";
import { CATEGORIES, CURRENCIES, initialsOf, MODULES, TIMEZONES } from "../catalog";
import {
  countFilledOptionalFields,
  draftCategoryLabel,
  EMPTY_DRAFT,
  fromBusiness,
  hasOptionalIdentityError,
  IDENTITY_FIELDS,
  serverFieldErrors,
  stepOf,
  toInput,
  validateBoss,
  validateIdentity,
  type BusinessDraft,
  type DraftErrors,
  type DraftField,
} from "../draft";
import { businessErrorMessage } from "../errors";
import { businessesStore } from "../stores/businesses.store";
import "../styles/business-wizard.css";
import type { Business, CategoryId, ModuleId } from "../types";
import { ModuleIcon } from "./ModuleIcon";

const STEPS = [
  { number: 1, label: "Identidad", eyebrow: "PASO 1 DE 3 · IDENTIDAD" },
  { number: 2, label: "Módulos", eyebrow: "PASO 2 DE 3 · MÓDULOS" },
  { number: 3, label: "Responsable", eyebrow: "PASO 3 DE 3 · RESPONSABLE" },
] as const;

const STEP_MEDIA = [
  "/images/workspace-home/create-business.jpg",
  "/images/workspace-home/configure-modules.jpg",
  "/images/workspace-home/team-access.jpg",
] as const;

interface BusinessWizardProps {
  /** The business to edit; without it the wizard creates a new one. */
  business?: Business;
  /** The person leaves without saving. */
  onCancel: () => void;
  /** The business was saved. */
  onSaved: (business: Business) => void;
}

function ArrowLeftIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19 12H5m6 6-6-6 6-6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ArrowRightIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h14m-6-6 6 6-6 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M20 6 9 17l-5-5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="m6 9 6 6 6-6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AlertCircleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 8v5m0 3.2h.01"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShieldLockIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3 5 6v6c0 4.6 3.1 7.9 7 9 3.9-1.1 7-4.4 7-9V6l-7-3Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.5 12.2 11.2 14l3.5-3.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function UserOutlineIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.5 19.5a6.5 6.5 0 0 1 13 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function UserDirectIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="9.5" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.75" />
      <path d="M3.5 19.5a6 6 0 0 1 12 0" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
      <path d="m16 11.5 1.8 1.8 3.2-3.6" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MailInviteIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
      <path d="m4.5 7 7.5 5.5L19.5 7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function BuildingOutlineIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 20h16M6 20V6.5A1.5 1.5 0 0 1 7.5 5h9A1.5 1.5 0 0 1 18 6.5V20M10 9h4M10 13h4M10 20v-3h4v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function GridModulesIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.8" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.8" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.8" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CategoryIcon({ id }: { id: CategoryId }) {
  switch (id) {
    case "gastronomy":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4 17h16M6 17a6 6 0 0 1 12 0M12 8V6m-2 0h4M5 20h14"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "retail":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6 8h12l1 11.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5L6 8Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M9 8V6.5a3 3 0 0 1 6 0V8"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    case "professional-services":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 12.5h17"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    case "health-wellness":
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 20s-7-4.5-7-10.2A4.3 4.3 0 0 1 9.3 5.5c1.2 0 2.2.6 2.7 1.5.5-.9 1.5-1.5 2.7-1.5A4.3 4.3 0 0 1 19 9.8C19 15.5 12 20 12 20Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 11.5h5M12 9v5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" stroke="currentColor" strokeWidth="1.75" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" stroke="currentColor" strokeWidth="1.75" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M16.75 13.75v6M13.75 16.75h6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
  }
}

/**
 * Centered three-step flow to create or edit a business: identity, operational modules, and responsible boss.
 * Client validation runs before advancing or submitting, and server-side validation errors map back to each field.
 */
export const BusinessWizard = observer(function BusinessWizard({ business, onCancel, onSaved }: BusinessWizardProps) {
  const editing = Boolean(business);
  const baseId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const owner = superAdminSessionStore.superAdmin;
  const [initial] = useState(() => initialResponsibility(business, owner));
  const [self, setSelf] = useState(initial.self);
  const delegatedBoss = useRef(initial.self ? null : initial.boss);
  const [initialDraft] = useState(() => ({ ...(business ? fromBusiness(business) : EMPTY_DRAFT), boss: initial.boss }));
  const [draft, setDraft] = useState<BusinessDraft>(initialDraft);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [modulesReviewed, setModulesReviewed] = useState(editing);
  const [optionalOpen, setOptionalOpen] = useState(() =>
    Boolean(business && countFilledOptionalFields(fromBusiness(business)) > 0),
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // The same submission always carries the same key, so a double click or a retry never creates two businesses.
  // If the data changes, it is another request and gets a new key.
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const fieldId = (field: string) => `${baseId}-${field}`;

  const bossName = draft.boss?.name ?? "";
  const bossEmail = draft.boss?.email ?? "";
  const bossValidation = validateBoss({ name: bossName, email: bossEmail });
  if (!self && owner && bossEmail.trim().toLowerCase() === owner.email.toLowerCase()) {
    bossValidation.email = "Para usar tu propio correo, selecciona «Yo mismo».";
  }
  const bossReady = !bossValidation.name && !bossValidation.email;

  const identityReady =
    draft.name.trim().length >= 2 &&
    Boolean(draft.category) &&
    (draft.category !== "other" || draft.categoryOther.trim().length >= 2);
  const filledOptionalCount = countFilledOptionalFields(draft);

  const originalBossEmail = business?.boss.email ?? null;
  const normalizedBossEmail = bossEmail.trim().toLowerCase();
  const bossReplaced = Boolean(
    editing && originalBossEmail && normalizedBossEmail && normalizedBossEmail !== originalBossEmail.toLowerCase(),
  );
  const bossNameChangedOnly = Boolean(
    editing && originalBossEmail && !bossReplaced && bossName.trim() !== (business?.boss.name ?? ""),
  );

  const categoryText = draftCategoryLabel(draft);
  const selectedModuleNames = MODULES.filter((item) => draft.modules.includes(item.id)).map((item) => item.name);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  function update<K extends keyof BusinessDraft>(field: K, value: BusinessDraft[K]) {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError(null);
  }

  function selectResponsibility(nextSelf: boolean) {
    if (self === nextSelf || !owner) return;
    if (!self) delegatedBoss.current = draft.boss;
    setSelf(nextSelf);
    update("boss", nextSelf ? { name: owner.username, email: owner.email } : delegatedBoss.current);
    setErrors((current) => ({ ...current, bossName: undefined, bossEmail: undefined }));
  }

  function updateBoss(field: "name" | "email", value: string) {
    setDraft((current) => {
      const nextName = field === "name" ? value : (current.boss?.name ?? "");
      const nextEmail = field === "email" ? value : (current.boss?.email ?? "");
      const hasAny = nextName.length > 0 || nextEmail.length > 0;
      return {
        ...current,
        boss: hasAny ? { name: nextName, email: nextEmail } : null,
      };
    });
    setErrors((current) => ({
      ...current,
      boss: undefined,
      [field === "name" ? "bossName" : "bossEmail"]: undefined,
    }));
    setFormError(null);
  }

  function goTo(next: number, focus = true) {
    setStep(next);
    if (focus) requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }

  function requestCancel() {
    const original = { ...initialDraft, modules: [...initialDraft.modules].sort() };
    const current = { ...draft, modules: [...draft.modules].sort() };
    if (comparer.structural(current, original)) onCancel();
    else setConfirmDiscard(true);
  }

  function focusField(field: DraftField) {
    if (field === "boss" || field === "bossName") {
      requestAnimationFrame(() => document.getElementById("bs-boss-name")?.focus());
      return;
    }
    if (field === "bossEmail") {
      requestAnimationFrame(() => document.getElementById("bs-boss-email")?.focus());
      return;
    }
    const id = field === "category" ? fieldId("category-0") : fieldId(field);
    requestAnimationFrame(() => {
      const target = document.getElementById(id) ?? document.querySelector<HTMLElement>(`[name="${field}"]`);
      target?.focus();
    });
  }

  /** True when the identity is valid; otherwise shows the errors and focuses the first wrong field. */
  function checkIdentity(): boolean {
    const found = validateIdentity(draft);
    setErrors((current) => ({
      modules: current.modules,
      boss: current.boss,
      bossName: current.bossName,
      bossEmail: current.bossEmail,
      ...found,
    }));
    const first = IDENTITY_FIELDS.find((field) => found[field]);
    if (first) {
      if (hasOptionalIdentityError(found)) setOptionalOpen(true);
      if (step !== 0) goTo(0, false);
      focusField(first);
      return false;
    }
    return true;
  }

  /** True when the inline responsible boss fields are valid; otherwise marks errors and focuses the first invalid input. */
  function checkBoss(): boolean {
    const found = bossValidation;
    if (found.name || found.email) {
      setErrors((current) => ({
        ...current,
        boss: undefined,
        bossName: found.name,
        bossEmail: found.email,
      }));
      focusField(found.name ? "bossName" : "bossEmail");
      return false;
    }
    return true;
  }

  function navigate(next: number) {
    if (next > 0 && !checkIdentity()) return;
    if (next >= 1) setModulesReviewed(true);
    goTo(next);
  }

  function toggleModule(id: ModuleId) {
    update(
      "modules",
      draft.modules.includes(id) ? draft.modules.filter((item) => item !== id) : [...draft.modules, id],
    );
  }

  async function save() {
    const input = toInput(draft);
    const fingerprint = JSON.stringify(input);
    if (!editing && attempt.current?.fingerprint !== fingerprint) {
      attempt.current = { fingerprint, key: crypto.randomUUID() };
    }
    setSubmitting(true);
    setFormError(null);
    try {
      const saved =
        editing && business
          ? await businessesApi.update(business.id, input)
          : await businessesApi.create(input, attempt.current!.key);
      if (editing) businessesStore.replace(saved);
      businessesStore.invalidate();
      const name = saved.name;
      businessesStore.setNotice(
        editing
          ? `Configuración actualizada. ${name} conserva su espacio.${
              bossReplaced
                ? self
                  ? " El responsable anterior dejó de tener acceso."
                  : ` El responsable anterior dejó de tener acceso y enviaremos una invitación con código OTP a ${saved.boss.email}.`
                : ""
            }`
          : self
            ? `Creaste ${name}. Puedes entrar a configurarlo desde tu workspace.`
            : `Todo listo. ${name} ya está en tu workspace. Estamos enviando la invitación a ${saved.boss.email}: revisa su estado en la ficha, pestaña Equipo.`,
      );
      onSaved(saved);
    } catch (failure) {
      if (failure instanceof BusinessesError && failure.kind === "validation") {
        const fromServer = serverFieldErrors(failure.fields);
        const fields = Object.keys(fromServer) as DraftField[];
        setErrors(fromServer);
        setFormError(
          fields.length
            ? "El servicio no aceptó algunos datos. Revisa los campos marcados."
            : businessErrorMessage(failure),
        );
        if (fields.length) {
          if (hasOptionalIdentityError(fromServer)) setOptionalOpen(true);
          const target = Math.min(...fields.map(stepOf)) as 0 | 1 | 2;
          goTo(target, false);
          if (target === 0) {
            focusField(IDENTITY_FIELDS.find((field) => fromServer[field]) ?? "name");
          } else if (target === 2) {
            focusField(fromServer.bossName ? "bossName" : fromServer.bossEmail ? "bossEmail" : "boss");
          }
        }
      } else {
        setFormError(businessErrorMessage(failure));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (!checkIdentity()) return;
    if (step < 2) {
      navigate(step + 1);
      return;
    }
    if (!checkBoss()) return;
    void save();
  }

  function renderTextField(
    field: "name" | "legalName" | "taxId" | "phone" | "supportEmail" | "address" | "website",
    label: string,
    props: {
      placeholder: string;
      maxLength: number;
      type?: string;
      autoComplete?: string;
      required?: boolean;
      full?: boolean;
    },
  ) {
    const error = errors[field];
    const id = fieldId(field);
    return (
      <div className={`bs-wiz-field${props.full ? " bs-wiz-field-full" : ""}${error ? " has-error" : ""}`}>
        <Label htmlFor={id} className="bs-wiz-label">
          {label}
          {props.required && (
            <>
              {" "}
              <span className="bs-wiz-req" aria-hidden="true">
                *
              </span>
            </>
          )}
        </Label>
        <Input
          id={id}
          name={field}
          type={props.type ?? "text"}
          value={draft[field]}
          onChange={(event) => update(field, event.target.value)}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          autoComplete={props.autoComplete}
          required={props.required}
          error={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {error && (
          <p id={`${id}-error`} className="bs-wiz-error">
            {error}
          </p>
        )}
      </div>
    );
  }

  const currentStepMeta = STEPS[step] ?? STEPS[0];
  const bannerTitle =
    step === 0
      ? editing
        ? "Actualiza la identidad del negocio"
        : "Dale identidad a tu negocio"
      : step === 1
        ? "Elige los módulos operativos"
        : "Asigna al responsable del negocio";
  const bannerDescription =
    step === 0
      ? "Define el nombre, la categoría y los ajustes regionales con los que operará este espacio."
      : step === 1
        ? "Activa solo las herramientas que tu equipo necesita hoy. Podrás cambiarlas en cualquier momento."
        : "Elige si administrarás el negocio o si invitarás a otra persona por correo.";
  const bannerImage = STEP_MEDIA[step] ?? STEP_MEDIA[0];

  const bossInitials = initialsOf(bossName);
  const otpPillLabel = self ? "Acceso directo" : editing && bossReplaced ? "Nueva invitación OTP" : "Acceso por código OTP";
  const otpMessage = self
    ? `Podrás abrir este negocio desde tu workspace sin ingresar un código.${bossReplaced ? " Al guardar, el responsable anterior perderá el acceso." : ""}`
    : editing
    ? bossReplaced
      ? `Al guardar, el responsable anterior perderá el acceso y enviaremos una nueva invitación OTP a ${bossEmail.trim()}.`
      : bossNameChangedOnly
        ? "Solo se actualizará el nombre visible; el correo de ingreso y la sesión actual no cambian."
        : "Responsable actual con acceso activo por correo electrónico y código OTP de un solo uso."
    : `Al crear el negocio enviaremos un código OTP de un solo uso a ${bossEmail.trim() || "este correo"}. Tú conservas el control desde tu workspace.`;

  return (
    <div className="bs-wiz">
      {/* 1. Calm top navigation bar */}
      <header className="bs-wiz-topbar">
        <button type="button" className="bs-wiz-back" onClick={requestCancel} disabled={submitting}>
          <ArrowLeftIcon size={15} />
          <span>Volver a negocios</span>
        </button>
        <span className={`bs-wiz-mode-badge${editing ? " is-editing" : ""}`}>
          <span className="bs-wiz-mode-dot" aria-hidden="true" />
          <span>{editing ? "Editando negocio" : "Nuevo negocio"}</span>
        </span>
      </header>

      {/* 2. Minimalist pill-segmented 3-step bar */}
      <nav className="bs-wiz-stepper" aria-label="Pasos de configuración del negocio">
        {STEPS.map((item, index) => {
          const isActive = index === step;
          const isDone =
            index === 0 ? identityReady : index === 1 ? modulesReviewed : bossReady;
          const isComplete = isDone && !isActive;
          return (
            <button
              key={item.label}
              type="button"
              className={`bs-wiz-step-btn${isComplete ? " is-complete" : ""}`}
              aria-current={isActive ? "step" : undefined}
              onClick={() => navigate(index)}
            >
              <span className="bs-wiz-step-badge" aria-hidden="true">
                {isComplete ? <CheckIcon /> : item.number}
              </span>
              <span className="bs-wiz-step-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* 3. Compact Editorial Step Context Banner */}
      <section className="bs-wiz-banner" aria-labelledby={fieldId("step-heading")}>
        <div className="bs-wiz-banner-copy">
          <span className="bs-wiz-banner-eyebrow">{currentStepMeta.eyebrow}</span>
          <h1
            id={fieldId("step-heading")}
            ref={titleRef}
            tabIndex={-1}
            className="bs-wiz-banner-title"
          >
            {bannerTitle}
          </h1>
          <p className="bs-wiz-banner-desc">{bannerDescription}</p>
        </div>
        <div className="bs-wiz-banner-media" aria-hidden="true">
          <img
            key={step}
            src={bannerImage}
            alt=""
            className="bs-wiz-banner-image"
            loading="eager"
            decoding="async"
          />
        </div>
      </section>

      {/* 4. Active Step Form */}
      <form className="bs-wiz-form" onSubmit={handleSubmit} noValidate>
        {formError && (
          <div className="bs-wiz-alert" role="alert">
            <AlertCircleIcon />
            <p>{formError}</p>
          </div>
        )}

        {step === 0 && (
          <div key="step-0" className="bs-wiz-step-panel">
            <section className="bs-wiz-card" aria-label="Identidad del negocio">
              <div className="bs-wiz-section-head">
                <span>Información general</span>
              </div>

              <div className="bs-wiz-grid">
                {renderTextField("name", "Nombre comercial", {
                  placeholder: "Ej. Casa Oliva",
                  maxLength: 120,
                  autoComplete: "organization",
                  required: true,
                  full: true,
                })}

                <fieldset
                  className="bs-wiz-fieldset bs-wiz-field-full"
                  aria-describedby={errors.category ? fieldId("category-error") : undefined}
                >
                  <legend>
                    Categoría del negocio{" "}
                    <span className="bs-wiz-req" aria-hidden="true">
                      *
                    </span>
                  </legend>
                  <div className="bs-wiz-categories">
                    {CATEGORIES.map((category, index) => (
                      <label className="bs-wiz-category-card" key={category.id}>
                        <input
                          id={fieldId(`category-${index}`)}
                          type="radio"
                          name="category"
                          value={category.id}
                          checked={draft.category === category.id}
                          onChange={() => update("category", category.id)}
                        />
                        <span className="bs-wiz-category-pill">
                          <span className="bs-wiz-category-icon" aria-hidden="true">
                            <CategoryIcon id={category.id} />
                          </span>
                          <span className="bs-wiz-category-name">{category.name}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  {errors.category && (
                    <p id={fieldId("category-error")} className="bs-wiz-error">
                      {errors.category}
                    </p>
                  )}
                </fieldset>

                {draft.category === "other" && (
                  <div
                    className={`bs-wiz-field bs-wiz-field-full bs-wiz-category-other${errors.categoryOther ? " has-error" : ""}`}
                  >
                    <Label htmlFor={fieldId("categoryOther")} className="bs-wiz-label">
                      Especifica tu categoría{" "}
                      <span className="bs-wiz-req" aria-hidden="true">
                        *
                      </span>
                    </Label>
                    <Input
                      id={fieldId("categoryOther")}
                      name="categoryOther"
                      value={draft.categoryOther}
                      onChange={(event) => update("categoryOther", event.target.value)}
                      placeholder="Ej. Floristería, coworking o academia"
                      maxLength={60}
                      required
                      error={Boolean(errors.categoryOther)}
                      aria-describedby={errors.categoryOther ? `${fieldId("categoryOther")}-error` : undefined}
                    />
                    {errors.categoryOther && (
                      <p id={`${fieldId("categoryOther")}-error`} className="bs-wiz-error">
                        {errors.categoryOther}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="bs-wiz-section-divider" aria-hidden="true" />

              <div className="bs-wiz-section-head">
                <span>Configuración regional</span>
              </div>

              <div className="bs-wiz-grid">
                <div className={`bs-wiz-field${errors.currency ? " has-error" : ""}`}>
                  <Label className="bs-wiz-label">Moneda</Label>
                  <Select
                    name="currency"
                    aria-label="Moneda"
                    options={CURRENCIES}
                    defaultValue={draft.currency}
                    onChange={(value) => update("currency", value)}
                    error={Boolean(errors.currency)}
                    aria-describedby={errors.currency ? `${fieldId("currency")}-error` : undefined}
                  />
                  {errors.currency && (
                    <p id={`${fieldId("currency")}-error`} className="bs-wiz-error">
                      {errors.currency}
                    </p>
                  )}
                </div>

                <div className={`bs-wiz-field${errors.timezone ? " has-error" : ""}`}>
                  <Label className="bs-wiz-label">Zona horaria</Label>
                  <Select
                    name="timezone"
                    aria-label="Zona horaria"
                    options={TIMEZONES}
                    defaultValue={draft.timezone}
                    onChange={(value) => update("timezone", value)}
                    error={Boolean(errors.timezone)}
                    aria-describedby={errors.timezone ? `${fieldId("timezone")}-error` : undefined}
                  />
                  {errors.timezone && (
                    <p id={`${fieldId("timezone")}-error`} className="bs-wiz-error">
                      {errors.timezone}
                    </p>
                  )}
                </div>
              </div>
            </section>

            <section className="bs-wiz-disclosure" aria-label="Información fiscal y contacto">
              <button
                type="button"
                className="bs-wiz-disclosure-trigger"
                aria-expanded={optionalOpen}
                aria-controls={fieldId("optional-fields")}
                onClick={() => setOptionalOpen((open) => !open)}
              >
                <span className="bs-wiz-disclosure-copy">
                  <strong>Información fiscal y contacto</strong>
                  <span>Razón social, NIT, teléfono, correo de soporte, dirección y sitio web</span>
                </span>
                <span className="bs-wiz-disclosure-meta">
                  <span className={`bs-wiz-pill${filledOptionalCount > 0 ? " is-accent" : ""}`}>
                    {filledOptionalCount > 0
                      ? `${filledOptionalCount} ${filledOptionalCount === 1 ? "completado" : "completados"}`
                      : "Opcional"}
                  </span>
                  <span className="bs-wiz-chevron" aria-hidden="true">
                    <ChevronDownIcon />
                  </span>
                </span>
              </button>

              {optionalOpen && (
                <div id={fieldId("optional-fields")} className="bs-wiz-disclosure-body">
                  <div className="bs-wiz-grid">
                    {renderTextField("legalName", "Razón social", {
                      placeholder: "Ej. Casa Oliva S.A.S.",
                      maxLength: 150,
                    })}
                    {renderTextField("taxId", "NIT / ID fiscal", {
                      placeholder: "Ej. 900.123.456-7",
                      maxLength: 40,
                    })}
                    {renderTextField("phone", "Teléfono de contacto", {
                      placeholder: "+57 300 123 4567",
                      maxLength: 25,
                      type: "tel",
                      autoComplete: "tel",
                    })}
                    {renderTextField("supportEmail", "Correo de asistencia", {
                      placeholder: "hola@tunegocio.com",
                      maxLength: 254,
                      type: "email",
                      autoComplete: "email",
                    })}
                    {renderTextField("address", "Dirección", {
                      placeholder: "Calle, número y ciudad",
                      maxLength: 200,
                      autoComplete: "street-address",
                      full: true,
                    })}
                    {renderTextField("website", "Sitio web", {
                      placeholder: "https://tunegocio.com",
                      maxLength: 200,
                      type: "url",
                      autoComplete: "url",
                      full: true,
                    })}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {step === 1 && (
          <div key="step-1" className="bs-wiz-step-panel">
            <section className="bs-wiz-card" aria-label="Módulos disponibles">
              <div className="bs-wiz-modules-bar">
                <span className="bs-wiz-modules-available">{MODULES.length} módulos disponibles</span>
                <span
                  className={`bs-wiz-modules-count${draft.modules.length > 0 ? " is-active" : ""}`}
                  role="status"
                >
                  {draft.modules.length} {draft.modules.length === 1 ? "seleccionado" : "seleccionados"}
                </span>
              </div>

              <div className="bs-wiz-module-grid">
                {MODULES.map((module) => (
                  <label className="bs-wiz-module-card" key={module.id}>
                    <input
                      type="checkbox"
                      name="modules"
                      value={module.id}
                      aria-label={module.name}
                      checked={draft.modules.includes(module.id)}
                      onChange={() => toggleModule(module.id)}
                    />
                    <span className="bs-wiz-module-top">
                      <ModuleIcon module={module} />
                      <span className="bs-wiz-switch" aria-hidden="true" />
                    </span>
                    <strong className="bs-wiz-module-name">{module.name}</strong>
                    <p className="bs-wiz-module-desc">{module.description}</p>
                    <span className="bs-wiz-module-tags">
                      {module.tags.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </span>
                  </label>
                ))}
              </div>

              {errors.modules && (
                <p className="bs-wiz-error" role="alert">
                  {errors.modules}
                </p>
              )}

              <p className="bs-wiz-footnote">
                Puedes crear el negocio sin módulos activos y habilitarlos más adelante.
              </p>
            </section>
          </div>
        )}

        {step === 2 && (
          <div key="step-2" className="bs-wiz-step-panel">
            <section className="bs-wiz-card" aria-label="Datos del responsable">
              {errors.boss && (
                <div className="bs-wiz-alert bs-wiz-alert-inline" role="alert">
                  <AlertCircleIcon />
                  <p>{errors.boss}</p>
                </div>
              )}

              <fieldset className="bs-wiz-fieldset bs-wiz-owner-fieldset">
                <legend>Responsable del negocio</legend>
                <div className="bs-wiz-owner-modes">
                  <label className={`bs-wiz-owner-mode${!owner || submitting ? " is-disabled" : ""}`}>
                    <input
                      type="radio"
                      name="responsibility"
                      checked={self}
                      disabled={!owner || submitting}
                      onChange={() => selectResponsibility(true)}
                    />
                    <span className="bs-wiz-owner-mode-top">
                      <span className="bs-wiz-owner-mode-icon" aria-hidden="true">
                        <UserDirectIcon />
                      </span>
                      <span className="bs-wiz-owner-mode-check" aria-hidden="true">
                        <CheckIcon size={11} />
                      </span>
                    </span>
                    <strong className="bs-wiz-owner-mode-title">Yo mismo</strong>
                    <span className="bs-wiz-owner-mode-desc">
                      Administrarás el negocio con acceso directo en 1 clic sin código OTP.
                    </span>
                  </label>

                  <label className={`bs-wiz-owner-mode${submitting ? " is-disabled" : ""}`}>
                    <input
                      type="radio"
                      name="responsibility"
                      checked={!self}
                      disabled={submitting}
                      onChange={() => selectResponsibility(false)}
                    />
                    <span className="bs-wiz-owner-mode-top">
                      <span className="bs-wiz-owner-mode-icon" aria-hidden="true">
                        <MailInviteIcon />
                      </span>
                      <span className="bs-wiz-owner-mode-check" aria-hidden="true">
                        <CheckIcon size={11} />
                      </span>
                    </span>
                    <strong className="bs-wiz-owner-mode-title">Asignar a otra persona</strong>
                    <span className="bs-wiz-owner-mode-desc">
                      Enviaremos una invitación por correo con código OTP de un solo uso.
                    </span>
                  </label>
                </div>
              </fieldset>
              {!self && <div className="bs-wiz-grid">
                <div className={`bs-wiz-field${errors.bossName ? " has-error" : ""}`}>
                  <Label htmlFor="bs-boss-name" className="bs-wiz-label">
                    Nombre completo{" "}
                    <span className="bs-wiz-req" aria-hidden="true">
                      *
                    </span>
                  </Label>
                  <Input
                    id="bs-boss-name"
                    name="bossName"
                    value={bossName}
                    onChange={(event) => updateBoss("name", event.target.value)}
                    placeholder="Ej. Laura Martínez"
                    maxLength={100}
                    autoComplete="name"
                    required
                    error={Boolean(errors.bossName)}
                    aria-describedby={errors.bossName ? "bs-boss-name-error" : undefined}
                  />
                  {errors.bossName && (
                    <p id="bs-boss-name-error" className="bs-wiz-error">
                      {errors.bossName}
                    </p>
                  )}
                </div>

                <div className={`bs-wiz-field${errors.bossEmail ? " has-error" : ""}`}>
                  <Label htmlFor="bs-boss-email" className="bs-wiz-label">
                    Correo electrónico{" "}
                    <span className="bs-wiz-req" aria-hidden="true">
                      *
                    </span>
                  </Label>
                  <Input
                    id="bs-boss-email"
                    name="bossEmail"
                    type="email"
                    value={bossEmail}
                    onChange={(event) => updateBoss("email", event.target.value)}
                    placeholder="laura@tunegocio.com"
                    maxLength={254}
                    autoComplete="email"
                    required
                    error={Boolean(errors.bossEmail)}
                    aria-describedby={errors.bossEmail ? "bs-boss-email-error" : undefined}
                  />
                  {errors.bossEmail && (
                    <p id="bs-boss-email-error" className="bs-wiz-error">
                      {errors.bossEmail}
                    </p>
                  )}
                </div>
              </div>}

              <div className={`bs-wiz-access-preview${bossReplaced ? " is-warning" : ""}`}>
                <div className="bs-wiz-access-top">
                  <span className="bs-wiz-boss-avatar" aria-hidden="true">
                    {bossInitials || <UserOutlineIcon />}
                  </span>
                  <div className="bs-wiz-access-identity">
                    <strong className="bs-wiz-access-name">
                      {bossName.trim() || "Responsable por asignar"}
                    </strong>
                    <span className="bs-wiz-access-email">
                      {bossEmail.trim() || "Ingresa el correo para enviar la invitación"}
                    </span>
                  </div>
                  <span className="bs-wiz-access-pill">
                    <ShieldLockIcon />
                    <span>{otpPillLabel}</span>
                  </span>
                </div>
                <p className="bs-wiz-access-note">{otpMessage}</p>
              </div>
            </section>

            <section className="bs-wiz-review" aria-label="Resumen antes de guardar">
              <div className="bs-wiz-review-header">
                <h2 className="bs-wiz-review-title">Resumen antes de guardar</h2>
              </div>
              <div className="bs-wiz-review-grid">
                <div className="bs-wiz-review-cell">
                  <div className="bs-wiz-review-head">
                    <span className="bs-wiz-review-label">
                      <BuildingOutlineIcon />
                      <span>Negocio</span>
                    </span>
                    <button type="button" className="bs-wiz-review-edit" onClick={() => goTo(0)}>
                      Editar
                    </button>
                  </div>
                  <strong className="bs-wiz-review-value">{draft.name.trim() || "Sin nombre"}</strong>
                  <span className="bs-wiz-review-sub">
                    {categoryText || "Sin categoría"} · {draft.currency}
                  </span>
                </div>

                <div className="bs-wiz-review-cell">
                  <div className="bs-wiz-review-head">
                    <span className="bs-wiz-review-label">
                      <GridModulesIcon />
                      <span>Módulos</span>
                    </span>
                    <button type="button" className="bs-wiz-review-edit" onClick={() => goTo(1)}>
                      Editar
                    </button>
                  </div>
                  <strong className="bs-wiz-review-value">
                    {draft.modules.length} {draft.modules.length === 1 ? "activo" : "activos"}
                  </strong>
                  <span className="bs-wiz-review-sub">
                    {selectedModuleNames.length > 0 ? selectedModuleNames.join(", ") : "Sin módulos"}
                  </span>
                </div>

                <div className="bs-wiz-review-cell">
                  <div className="bs-wiz-review-head">
                    <span className="bs-wiz-review-label">
                      <UserOutlineIcon size={14} />
                      <span>Responsable</span>
                    </span>
                  </div>
                  <strong className="bs-wiz-review-value">{bossName.trim() || "Por definir"}</strong>
                  <span className="bs-wiz-review-sub">{bossEmail.trim() || "—"}</span>
                </div>
              </div>
            </section>
          </div>
        )}

        <footer className="bs-wiz-footer">
          <Button
            type="button"
            variant="outline"
            className="bs-wiz-btn-secondary"
            startIcon={step > 0 ? <ArrowLeftIcon size={15} /> : undefined}
            onClick={() => (step > 0 ? goTo(step - 1) : requestCancel())}
            disabled={submitting}
          >
            {step > 0 ? "Atrás" : "Cancelar"}
          </Button>

          <div className="bs-wiz-footer-right">
            <span className="bs-wiz-step-indicator">Paso {step + 1} de 3</span>
            <Button
              type="submit"
              variant="primary"
              className="bs-wiz-btn-primary"
              loading={submitting}
              disabled={submitting}
              endIcon={step < 2 ? <ArrowRightIcon size={15} /> : undefined}
            >
              {submitting ? "Guardando…" : step === 2 ? (editing ? "Guardar cambios" : "Crear negocio") : "Continuar"}
            </Button>
          </div>
        </footer>
      </form>
      <ConfigModal open={confirmDiscard} onClose={() => setConfirmDiscard(false)} labelledBy={fieldId("discard-title")} className="bs-dialog">
        <div className="grid max-w-md gap-4 p-6">
          <h2 id={fieldId("discard-title")} className="text-lg font-bold">¿Salir sin guardar?</h2>
          <p>Si sales, se perderán los cambios que hiciste en este negocio.</p>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="outline" className="ws-secondary" onClick={() => setConfirmDiscard(false)}>Seguir editando</Button>
            <Button variant="primary" className="ws-primary" onClick={onCancel}>Descartar cambios</Button>
          </div>
        </div>
      </ConfigModal>
    </div>
  );
});
