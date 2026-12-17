import { generatePath } from "react-router";
import { ArrowTopRightOnSquareIcon } from "@heroicons/react/24/outline";
import { roomQuery } from "../api/operationApi";
import { ROOM_DISPLAY_PATH } from "./room";

interface Props {
  businessId: string;
  secondary?: boolean;
  queue?: { id: string; name: string };
}

export function RoomLink({ businessId, secondary = false, queue }: Props) {
  return (
    <a
      className={secondary ? "nd-secondary" : "nd-primary"}
      href={generatePath(ROOM_DISPLAY_PATH, { businessId }) + roomQuery(queue?.id)}
      target="_blank"
      rel="noopener noreferrer"
    >
      {queue ? "Abrir pantalla" : "Abrir pantalla de sala"}
      <ArrowTopRightOnSquareIcon aria-hidden="true" className="size-4" />
      <span className="sr-only">{queue ? ` de ${queue.name}` : ""} en otra pestaña</span>
    </a>
  );
}
