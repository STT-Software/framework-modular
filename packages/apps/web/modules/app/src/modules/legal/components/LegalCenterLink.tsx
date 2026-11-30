import { Link } from "react-router";
import { LEGAL_PATHS } from "../paths";

export function LegalCenterLink() {
  return (
    <Link to={LEGAL_PATHS.terms} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
      Centro legal
    </Link>
  );
}
