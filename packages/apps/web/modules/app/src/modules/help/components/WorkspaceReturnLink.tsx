import { observer } from "mobx-react-lite";
import { Link } from "react-router";
import { superAdminSessionStore } from "@/modules/super-admin-auth";

export const WorkspaceReturnLink = observer(() =>
  superAdminSessionStore.isAuthenticated ? <Link to="/workspace">Volver al workspace</Link> : null,
);
