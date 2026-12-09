import { notFound } from "next/navigation";
import { PearlKit } from "./pearl-kit";

export default function PearlKitPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <PearlKit />;
}
