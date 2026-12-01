"use client";

import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  LayoutTemplate,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRequestJSON } from "@/lib/api";
import {
  jsonRequest,
  requestMessage,
  signalSessionChange,
  useAccount,
} from "@/lib/history-api";
import { historyPath } from "@/lib/history-routes";
import HistoryMessage from "../history/HistoryMessage";

export default function AccountScreen({ returnTo }: { returnTo: string }) {
  const history = useTranslations("history");
  const request = useRequestJSON();
  const { result, reload } = useAccount();
  const [signedOut, setSignedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logOut() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await request<void>("/api/auth/session", { method: "DELETE" });
      setSignedOut(true);
      signalSessionChange();
    } catch (error) {
      setError(requestMessage(error, history("signOutFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-8 pb-16 sm:px-6 sm:pt-14">
      <Link
        href={historyPath()}
        className="text-muted-foreground hover:text-primary mb-5 inline-flex min-h-9 items-center gap-2 text-sm hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {history("title")}
      </Link>
      <header className="mb-6 space-y-3">
        <span className="bg-primary/10 text-primary grid size-11 place-items-center rounded-md">
          <Mail aria-hidden className="size-5" />
        </span>
        <h1 className="text-3xl tracking-tight sm:text-4xl">
          {history("accountTitle")}
        </h1>
        <p className="text-muted-foreground text-sm leading-6">
          {history("accountDescription")}
        </p>
      </header>

      {result.state === "loading" ? (
        <HistoryMessage loading title={history("checkingAccount")} />
      ) : result.state === "error" ? (
        <HistoryMessage
          title={history("accountLoadFailed")}
          description={requestMessage(result.error, history("tryAgain"))}
          action={
            <Button variant="outline" onClick={reload}>
              {history("retry")}
            </Button>
          }
        />
      ) : result.data.email ? (
        <Card className="space-y-4 p-5 shadow-none sm:p-6">
          <div>
            <h2 className="text-muted-foreground text-sm font-medium">
              {history("signedInAs")}
            </h2>
            <p
              dir="ltr"
              className="mt-1 text-lg font-semibold [overflow-wrap:anywhere]"
            >
              {result.data.email}
            </p>
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild className="shadow-none">
              <Link href={returnTo}>
                {history(
                  returnTo === historyPath("cloud")
                    ? "viewAccountReports"
                    : "continue",
                )}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" className="shadow-none">
              <Link href="/showcase">
                <LayoutTemplate aria-hidden />
                {history("manageShowcases")}
              </Link>
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void logOut()}
              className="shadow-none"
            >
              {history(busy ? "signingOut" : "signOut")}
            </Button>
          </div>
        </Card>
      ) : result.data.available === false ? (
        <HistoryMessage
          title={history("emailUnavailable")}
          description={history("emailUnavailableHint")}
          action={
            <Button asChild variant="outline">
              <Link href={historyPath()}>{history("viewBrowserReports")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {signedOut && (
            <p className="bg-muted rounded-md px-4 py-3 text-sm" role="status">
              {history("signedOutHint")}
            </p>
          )}
          <EmailSignIn returnTo={returnTo} />
        </div>
      )}
    </div>
  );
}

function EmailSignIn({ returnTo }: { returnTo: string }) {
  const history = useTranslations("history");
  const request = useRequestJSON();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState<{
    email: string;
    resendAt: number;
  }>();
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState("");
  const [resent, setResent] = useState(false);
  const emailField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!challenge) return;
    codeField.current?.focus();
    const timer = window.setInterval(() => {
      const next = Math.max(
        0,
        Math.ceil((challenge.resendAt - Date.now()) / 1000),
      );
      setWait(next);
      if (!next) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  async function requestCode(address: string) {
    if (busy) return;
    setBusy("send");
    setError("");
    setResent(false);
    try {
      await request("/api/auth/code", jsonRequest({ email: address }));
      setResent(!!challenge);
      setCode("");
      setWait(60);
      setChallenge({ email: address, resendAt: Date.now() + 60_000 });
    } catch (error) {
      setError(requestMessage(error, history("codeFailed")));
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!challenge) return requestCode(email.trim());
    setBusy("verify");
    setError("");
    try {
      await request(
        "/api/auth/session",
        jsonRequest({ email: challenge.email, code }),
      );
      signalSessionChange();
      router.replace(returnTo);
    } catch (error) {
      setError(requestMessage(error, history("signInFailed")));
      codeField.current?.focus();
    } finally {
      setBusy(null);
    }
  }

  function editEmail() {
    setChallenge(undefined);
    setError("");
    requestAnimationFrame(() => emailField.current?.focus());
  }

  return (
    <Card className="p-5 shadow-none sm:p-6">
      <form
        className="space-y-4"
        onSubmit={(event) => void submit(event)}
        aria-busy={busy !== null}
      >
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <KeyRound aria-hidden className="text-primary size-4" />
          {history(challenge ? "enterCode" : "emailSignIn")}
        </h2>
        {!challenge ? (
          <div className="space-y-2">
            <Label htmlFor="account-email">{history("emailAddress")}</Label>
            <Input
              id="account-email"
              ref={emailField}
              type="email"
              name="email"
              autoComplete="email"
              dir="ltr"
              spellCheck={false}
              placeholder="name@example.com"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 shadow-none"
            />
          </div>
        ) : (
          <div className="space-y-3">
            <p
              id="account-code-hint"
              className="text-muted-foreground text-sm leading-6 [overflow-wrap:anywhere]"
            >
              {history("codeHint", { email: challenge.email })}
            </p>
            <div className="space-y-2">
              <Label htmlFor="account-code">{history("codeLabel")}</Label>
              <Input
                id="account-code"
                ref={codeField}
                type="text"
                name="code"
                dir="ltr"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                required
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
                aria-describedby="account-code-hint"
                className="h-11 font-mono text-xl tracking-[0.34em] shadow-none md:text-lg"
              />
            </div>
          </div>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {resent && !error && (
          <p className="text-muted-foreground text-sm" role="status">
            {history("codeResent")}
          </p>
        )}
        <Button
          type="submit"
          disabled={busy !== null || (!!challenge && code.length !== 6)}
          className="h-11 w-full shadow-none"
        >
          {history(
            challenge
              ? busy === "verify"
                ? "verifying"
                : "signIn"
              : busy === "send"
                ? "sendingCode"
                : "sendCode",
          )}
        </Button>
        {challenge && (
          <div className="flex flex-wrap items-center justify-between gap-1">
            <Button
              type="button"
              variant="ghost"
              disabled={busy !== null}
              onClick={editEmail}
            >
              {history("editEmail")}
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!!wait || busy !== null}
              onClick={() => void requestCode(challenge.email)}
            >
              {wait
                ? history("resendWait", { seconds: wait })
                : history("resend")}
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}
