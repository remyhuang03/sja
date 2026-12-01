"use client";

import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { requestMessage } from "@/lib/history-api";

export default function DeleteReportButton({
  label,
  description,
  remove,
}: {
  label: string;
  description: string;
  remove: () => Promise<void> | void;
}) {
  const history = useTranslations("history");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await remove();
      setOpen(false);
    } catch (error) {
      setError(requestMessage(error, history("deleteFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (next) setError("");
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="shadow-none">
          <Trash2 aria-hidden />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%_-_2rem)] rounded-lg sm:max-w-md"
      >
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {error && (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            {history("cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void confirmDelete()}
          >
            {busy ? history("deleting") : history("confirmDelete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
