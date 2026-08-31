import { SignIn } from "@clerk/nextjs";

export default function LoginPage() {
  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col items-center justify-center py-8 sm:py-12">
      <SignIn routing="hash" forceRedirectUrl="/home" />
    </div>
  );
}
