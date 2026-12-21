export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // A composição visual do login (paisagem à esquerda, card Clerk à direita)
  // vive em `login/page.tsx`; o layout apenas garante uma raiz sem chrome.
  return <>{children}</>;
}
