import { useNavigate } from "react-router";
import { AuthRoleTabs, RoleGuideTrigger } from "@/components/auth/AuthRoleTabs";
import { PageMeta } from "@/shell/meta";
import { AuthCrossLinks } from "../components/AuthCrossLinks";
import { FormHeading } from "../components/FormHeading";
import SuperAdminLoginForm from "../components/SuperAdminLoginForm";

export default function LoginPage() {
  const navigate = useNavigate();

  return (
    <section className="sa-fade-in" aria-labelledby="login-title">
      <PageMeta title="Necto · Iniciar sesión" />
      <FormHeading
        id="login-title"
        eyebrow="BIENVENIDO A NECTO"
        title="Inicia sesión"
        subtitle="Qué bueno verte. Sigamos conectando."
      />

      <AuthRoleTabs active="owner" />

      <SuperAdminLoginForm onSuccess={() => navigate("/welcome", { replace: true })} />

      <AuthCrossLinks
        prompt="¿Aún no tienes una cuenta?"
        actionLabel="Regístrate"
        to="/super/register"
        className="mt-7"
        showBusinessDoor={false}
      />

      <div className="mt-3">
        <RoleGuideTrigger />
      </div>
    </section>
  );
}
