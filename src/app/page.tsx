import Link from "next/link";
import { FullScreenMessage } from "@/components/full-screen-message";

export default function Home() {
  return (
    <FullScreenMessage title="Amigo Invisible">
      <p>Para participar, abrí el link que te pasó quien organiza.</p>
      <Link href="/admin" className="inline-flex min-h-11 items-center font-bold underline">
        Soy quien organiza
      </Link>
    </FullScreenMessage>
  );
}
