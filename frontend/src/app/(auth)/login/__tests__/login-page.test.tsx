import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const signInMock = vi.hoisted(() => ({
  props: null as Record<string, unknown> | null,
}));

const themeMock = vi.hoisted(() => ({
  resolvedTheme: "light" as string | undefined,
  setTheme: vi.fn(),
}));

const mediaMock = vi.hoisted(() => ({
  mobile: false,
}));

vi.mock("@clerk/nextjs", () => ({
  SignIn: (props: Record<string, unknown>) => {
    signInMock.props = props;
    return <div data-testid="clerk-signin" />;
  },
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({
    resolvedTheme: themeMock.resolvedTheme,
    setTheme: themeMock.setTheme,
  }),
}));

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => mediaMock.mobile,
}));

import LoginPage from "../page";

function renderLogin() {
  signInMock.props = null;
  return renderToStaticMarkup(<LoginPage />);
}

afterEach(() => {
  themeMock.resolvedTheme = "light";
  themeMock.setTheme.mockClear();
  mediaMock.mobile = false;
});

describe("Login do Pareto Aurora", () => {
  it("renderiza a paisagem editorial, a marca e o eyebrow de acesso", () => {
    const html = renderLogin();

    expect(html).toContain('data-aurora-banner="porto"');
    expect(html).toContain('aria-label="Pareto Aurora"');
    expect(html).toContain('aria-label="Acesso ao Pareto"');
    expect(html).toContain("Pareto Aurora · Desktop");
    expect(html).toContain("Sistema Operacional do Economista");
    expect(html).toContain("Um lugar para acompanhar a operação");
    expect(html).toContain("<em>decisões</em>");
    expect(html).toContain("Do porto ao resultado");
    expect(html).toContain("Acesso ao workspace");
    expect(html).toMatch(/data-aurora-brand="(aurora|nala)"/);
    expect(html).toContain('data-aurora-variant="full"');
    expect(html).toContain('data-testid="clerk-signin"');
  });

  it("configura o SignIn com redirect funcional e aparência Aurora completa", () => {
    renderLogin();

    const props = signInMock.props;
    expect(props).not.toBeNull();
    expect(props?.routing).toBe("hash");
    expect(props?.forceRedirectUrl).toBe("/vendas");

    const appearance = props?.appearance as {
      layout?: { unsafe_disableDevelopmentModeWarnings?: boolean };
      elements?: Record<string, string>;
    };

    expect(appearance.layout?.unsafe_disableDevelopmentModeWarnings).toBe(true);

    const elements = appearance.elements ?? {};
    const expectedElements = [
      "rootBox",
      "cardBox",
      "card",
      "main",
      "header",
      "headerTitle",
      "headerSubtitle",
      "socialButtons",
      "socialButtonsBlockButton",
      "lastAuthenticationStrategyBadge",
      "dividerLine",
      "dividerText",
      "formFieldLabel",
      "formFieldInput",
      "formButtonPrimary",
      "footer",
      "footerActionLink",
    ];

    for (const element of expectedElements) {
      expect(elements[element], element).toBeTruthy();
    }
    expect(elements.lastAuthenticationStrategyBadge).toContain("clerkLastUsedBadge");
  });

  it("usa o redirect mobile e a marca Pareto Aurora quando a tela é pequena", () => {
    mediaMock.mobile = true;
    const html = renderLogin();

    expect(signInMock.props?.routing).toBe("hash");
    expect(signInMock.props?.forceRedirectUrl).toBe("/home");
    expect(html).toContain('data-aurora-brand="aurora"');
    expect(html).toContain('alt="Pareto Aurora"');
  });

  it("alterna Dia e Noite refletindo o tema resolvido", () => {
    themeMock.resolvedTheme = "light";
    let html = renderLogin();
    let buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
    let day = buttons.find((button) => button.includes("Dia"));
    let night = buttons.find((button) => button.includes("Noite"));

    expect(day).toContain('aria-pressed="true"');
    expect(night).toContain('aria-pressed="false"');
    expect(html).toContain("lucide-sun");
    expect(html).toContain("lucide-moon");

    themeMock.resolvedTheme = "dark";
    html = renderLogin();
    buttons = html.match(/<button[\s\S]*?<\/button>/g) ?? [];
    day = buttons.find((button) => button.includes("Dia"));
    night = buttons.find((button) => button.includes("Noite"));

    expect(day).toContain('aria-pressed="false"');
    expect(night).toContain('aria-pressed="true"');
  });

  it("preserva as correções críticas de contraste e overflow no CSS", () => {
    const css = readFileSync("src/app/(auth)/login/login.module.css", "utf8");

    expect(css).toContain("color: #fff6ec;");
    expect(css).toContain("rgba(24, 19, 36, 0.9) 0%");
    expect(css).toContain("rgba(31, 24, 46, 0.16) 72%");
    expect(css).toMatch(
      /\.clerkRoot,\s*\.clerkCardBox,\s*\.clerkCard,\s*\.clerkMain,\s*\.clerkSocialButtons,\s*\.clerkSocialButton\s*\{\s*overflow: visible !important;/,
    );
    expect(css).toContain(".clerkLastUsedBadge");
    expect(css).toContain("top: -10px !important;");
    expect(css).toContain("right: 10px !important;");
  });
});
