import { ConfigModal, type ConfigModalProps } from "@/components/configuration/ConfigModal";

export function Modal({ className = "nt-dialog", ...props }: ConfigModalProps) {
  return <ConfigModal {...props} className={className} />;
}
