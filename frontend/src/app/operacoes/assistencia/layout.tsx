import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Assistência Técnica & RMA | Pareto 2.0",
  description: "Gestão de garantias, diagnósticos de bancada e expedição de reparos.",
}

export default function OperationsAssistenciaLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
