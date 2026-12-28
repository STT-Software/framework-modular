import { CheckIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/elements/ui/button";
import { whatsAppSetupPath } from "@/modules/business-setup/public";
import { businessesStore, isOwnerAdmin, OwnerBusinessButton, type Business } from "@/modules/businesses";
import { superAdminSessionStore } from "@/modules/super-admin-auth";
import { useWorkspaceDetail } from "./WorkspaceDetailContext";

export function BusinessCreated({ business, onSkip }: { business: Business; onSkip: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { openBusinessDetail } = useWorkspaceDetail();
  const [showDelegate, setShowDelegate] = useState(false);
  const self = isOwnerAdmin(business, superAdminSessionStore.superAdmin?.email);

  useEffect(() => {
    heading.current?.focus();
  }, [business.id]);

  const clearNotice = () => businessesStore.setNotice(null);

  return (
    <div className="bs-wiz bs-wiz-created">
      <section className="bs-wiz-card bs-wiz-created-card" aria-label="Negocio creado">
        <span className="bs-wiz-created-badge" aria-hidden="true">
          <CheckIcon width={26} strokeWidth={2.3} />
        </span>
        <span className="bs-wiz-created-eyebrow">Negocio creado</span>
        <h1 ref={heading} tabIndex={-1} className="bs-wiz-created-title">{business.name} está listo</h1>
        <div className="bs-wiz-whatsapp">
          <img className="dark:invert" src="/images/support/whatsapp.png" width="36" height="36" alt="" />
          <h2>¿Quieres usar WhatsApp en tu negocio?</h2>
          <p className="bs-wiz-created-subtitle" aria-live="polite">
            {self
              ? "Prepara la conexión de tu línea comercial. También puedes hacerlo más tarde desde el espacio del negocio."
              : showDelegate
                ? `Pídele a ${business.boss.name} que entre con su correo y elija «Preparar WhatsApp» en el espacio del negocio. Puedes revisar su invitación en Equipo.`
                : `${business.boss.name} administrará este negocio. Solo quien lo administra puede autorizar la línea comercial.`}
          </p>
          <div className="bs-wiz-created-actions">
            {self ? (
              <OwnerBusinessButton
                business={business}
                variant="primary"
                size="md"
                className="bs-wiz-btn-primary"
                label="Conectar WhatsApp"
                destinationPath={whatsAppSetupPath(business.id)}
                onOpened={clearNotice}
              />
            ) : (
              <Button
                variant="primary"
                className="bs-wiz-btn-primary"
                onClick={() => showDelegate ? openBusinessDetail(business, "team") : setShowDelegate(true)}
              >
                {showDelegate ? "Revisar invitación" : "Conectar WhatsApp"}
              </Button>
            )}
            <Button variant="outline" className="bs-wiz-btn-secondary" onClick={onSkip}>
              Ahora no
            </Button>
          </div>
        </div>
        {self && (
          <OwnerBusinessButton
            business={business}
            variant="ghost"
            size="md"
            label="Configurar negocio ahora"
            className="bs-wiz-configure-link"
            onOpened={clearNotice}
          />
        )}
      </section>
    </div>
  );
}
