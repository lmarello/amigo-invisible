import { FullScreenMessage } from "@/components/full-screen-message";

export default function NotFound() {
  return (
    <FullScreenMessage title="No encontramos esta página">
      <p>Fijate si el link está completo o pedíselo de nuevo a quien organiza.</p>
    </FullScreenMessage>
  );
}
