"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRequestJSON } from "@/lib/api";
import categories from "@/data/nav/cates.json";

export default function WebsiteSubmissionPage() {
  const t = useTranslations("ui");
  const content = useTranslations("content");
  const request = useRequestJSON();
  const [category, setCategory] = useState("communities");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  return (
    <div className="site-container max-w-2xl py-9 sm:py-14">
      <Button
        asChild
        variant="ghost"
        className="text-muted-foreground mb-4 min-h-10 justify-start px-2"
      >
        <Link href="/nav">
          <ArrowLeft aria-hidden />
          {t("resources")}
        </Link>
      </Button>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        {t("suggestAWebsite")}
      </h1>
      <p className="text-muted-foreground mt-3 leading-relaxed">
        {t("websiteSubmissionIntro")}
      </p>
      {success ? (
        <Alert role="status" className="bg-card mt-6">
          <CheckCircle2 aria-hidden className="size-4" />
          <AlertDescription className="space-y-3">
            <p>{t("websiteSubmitted")}</p>
            <Button
              variant="outline"
              onClick={() => {
                setSuccess(false);
                setConsent(false);
              }}
            >
              {t("submitAnotherWebsite")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <form
          className="mt-6"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const form = new FormData(event.currentTarget);
            setBusy(true);
            setError("");
            try {
              await request("/api/v2/website-apply", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: form.get("name"),
                  url: form.get("url"),
                  description: form.get("description"),
                  category,
                  consent,
                }),
              });
              setSuccess(true);
            } catch (e) {
              setError(e instanceof Error ? e.message : t("submissionFailed"));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Card className="overflow-hidden shadow-none">
            <CardContent className="space-y-5 p-4 sm:p-6">
              <fieldset disabled={busy} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="website-name">{t("websiteName")}</Label>
                  <Input
                    id="website-name"
                    name="name"
                    required
                    maxLength={80}
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="website-url">{t("websiteUrl")}</Label>
                  <Input
                    id="website-url"
                    name="url"
                    type="url"
                    required
                    maxLength={2048}
                    placeholder="https://"
                  />
                  <p className="text-muted-foreground text-xs">
                    {t("websiteIconAutomatic")}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="website-category">
                    {t("websiteCategory")}
                  </Label>
                  <Select
                    value={category}
                    onValueChange={setCategory}
                    disabled={busy}
                  >
                    <SelectTrigger id="website-category" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.keys(categories).map((key) => (
                        <SelectItem key={key} value={key}>
                          {content(`category_${key}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="website-description">
                    {t("websiteDescription")}
                  </Label>
                  <Textarea
                    id="website-description"
                    name="description"
                    maxLength={300}
                    rows={3}
                  />
                </div>
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="website-consent"
                    checked={consent}
                    disabled={busy}
                    onCheckedChange={(value) => setConsent(value === true)}
                  />
                  <Label
                    htmlFor="website-consent"
                    className="text-sm leading-6"
                  >
                    {t("websiteConsent")}
                  </Label>
                </div>
              </fieldset>
              {error && (
                <Alert variant="destructive">
                  <CircleAlert aria-hidden className="size-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </CardContent>
            <CardFooter className="bg-muted/40 border-t p-4 sm:px-6">
              <Button
                type="submit"
                className="min-h-11 w-full sm:w-auto"
                disabled={busy || !consent}
              >
                {busy ? t("submitting") : t("submitApplication")}
              </Button>
            </CardFooter>
          </Card>
        </form>
      )}
    </div>
  );
}
