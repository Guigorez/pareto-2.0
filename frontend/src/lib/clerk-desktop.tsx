"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ClerkProvider as ReactClerkProvider } from "@clerk/react";

export * from "@clerk/react";

type ReactClerkProviderProps = React.ComponentProps<typeof ReactClerkProvider>;

export function ClerkProvider(
  props: Omit<ReactClerkProviderProps, "publishableKey"> & {
    publishableKey?: string;
  }
) {
  const router = useRouter();
  const publishableKey =
    props.publishableKey || process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "";

  return (
    <ReactClerkProvider
      routerPush={(to) => router.push(to)}
      routerReplace={(to) => router.replace(to)}
      signInUrl="/login"
      {...props}
      publishableKey={publishableKey}
    />
  );
}
