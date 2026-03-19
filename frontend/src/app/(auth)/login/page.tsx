import { SignIn } from "@clerk/nextjs";

export default function LoginPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[80vh] py-12">
      <SignIn routing="hash" forceRedirectUrl="/home" />
    </div>
  );
}
