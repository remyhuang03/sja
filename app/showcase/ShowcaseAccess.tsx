"use client";

import { LockKeyhole } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import HistoryMessage from "@/app/history/HistoryMessage";
import { Button } from "@/components/ui/button";
import { hasStatus, requestMessage } from "@/lib/history-api";
import { signInPath } from "@/lib/history-routes";

export default function ShowcaseAccess({
  error,
  returnTo,
  reload,
}: {
  error: unknown;
  returnTo: string;
  reload: () => void;
}) {
  const showcase = useTranslations("showcase");
  const history = useTranslations("history");
  if (hasStatus(error, 401)) {
    return (
      <HistoryMessage
        title={showcase("signInRequired")}
        action={
          <Button asChild className="shadow-none">
            <Link href={signInPath(returnTo)}>
              <LockKeyhole aria-hidden />
              {history("emailSignIn")}
            </Link>
          </Button>
        }
      />
    );
  }
  if (hasStatus(error, 404)) {
    return <HistoryMessage title={showcase("notFound")} />;
  }
  return (
    <HistoryMessage
      title={showcase("loadFailed")}
      description={requestMessage(error, history("tryAgain"))}
      action={
        <Button variant="outline" onClick={reload}>
          {history("retry")}
        </Button>
      }
    />
  );
}
