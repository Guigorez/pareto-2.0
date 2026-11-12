import { SignIn } from "@clerk/nextjs";
import styles from "./login.module.css";

export default function LoginPage() {
  return (
    <SignIn
      routing="hash"
      forceRedirectUrl="/vendas"
      appearance={{
        elements: {
          rootBox: styles.clerkRoot,
          cardBox: styles.clerkCardBox,
          card: styles.clerkCard,
          headerTitle: styles.clerkTitle,
          headerSubtitle: styles.clerkSubtitle,
          socialButtonsBlockButton: styles.clerkSocialButton,
          formFieldLabel: styles.clerkLabel,
          formFieldInput: styles.clerkInput,
          formButtonPrimary: styles.clerkPrimaryButton,
          footerActionLink: styles.clerkLink,
          footer: styles.clerkFooter,
        },
      }}
    />
  );
}
