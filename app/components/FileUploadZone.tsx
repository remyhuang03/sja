"use client";

import { FileText, Upload, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const projectExtensions = [
  ".sb3",
  ".cc3",
  ".pmp",
  ".bcm",
  ".bcm4",
  ".bcmkn",
  ".bcmknk",
  ".bcmknh",
  ".json",
];
export const projectMaxSize = 48;

type Props = {
  file: File | null;
  onFileChange: (file: File | null) => void;
  title?: string;
  disabled?: boolean;
  extensions?: readonly string[];
  maxSize?: number;
  className?: string;
};

export default function FileUploadZone({
  file,
  onFileChange,
  title,
  disabled = false,
  extensions = projectExtensions,
  maxSize = projectMaxSize,
  className,
}: Props) {
  const t = useTranslations("ui");
  const format = useFormatter();
  const descriptionId = useId();
  const titleId = useId();
  const fileNameId = useId();
  const input = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const label = title ?? t("projectFile");
  const formats = extensions.join(", ");

  function select(files: FileList | null) {
    if (disabled || !files?.length) return;
    if (files.length > 1) {
      setError(t("fileUploadSingleFile"));
      return;
    }
    const next = files[0];
    const suffix = next.name.slice(next.name.lastIndexOf(".")).toLowerCase();
    if (!extensions.includes(suffix)) {
      setError(t("unsupportedFileTypeAcceptedFormatsV0", { v0: formats }));
      return;
    }
    if (next.size > maxSize * 1024 * 1024) {
      setError(t("theFileMustNotExceedV0Mib", { v0: maxSize }));
      return;
    }
    setError("");
    onFileChange(next);
  }

  return (
    <div className={cn("min-w-0 space-y-2", className)}>
      <span id={titleId} className="text-sm font-semibold">
        {label}
      </span>
      <div
        className={cn(
          "bg-muted/25 relative overflow-hidden rounded-xl border border-dashed transition-colors",
          dragging
            ? "border-primary bg-primary/10"
            : "border-input hover:border-primary/65",
        )}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )) {
            setDragging(false);
          }
        }}
        onDrop={(event) => {
          if (!event.dataTransfer.files.length) return;
          event.preventDefault();
          setDragging(false);
          select(event.dataTransfer.files);
        }}
      >
        <input
          ref={input}
          type="file"
          accept={extensions.join(",")}
          aria-labelledby={titleId}
          className="hidden"
          disabled={disabled}
          onChange={(event) => {
            select(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
        <button
          ref={choose}
          type="button"
          aria-label={t("fileUploadChooseFor", { title: label })}
          aria-describedby={
            file ? `${fileNameId} ${descriptionId}` : descriptionId
          }
          className="focus-visible:outline-ring flex w-full flex-col items-center gap-2 px-4 py-5 text-center focus-visible:outline-2 focus-visible:-outline-offset-2 disabled:opacity-60"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <span className="bg-primary/10 text-primary grid size-10 shrink-0 place-items-center rounded-xl">
            {file ? (
              <FileText aria-hidden className="size-5" />
            ) : (
              <Upload aria-hidden className="size-5" />
            )}
          </span>
          <span
            id={fileNameId}
            className="w-full text-sm font-semibold [overflow-wrap:anywhere]"
          >
            {file?.name ??
              (dragging ? t("dropTheFileHere") : t("fileUploadChoose"))}
          </span>
          <span
            id={descriptionId}
            className="text-muted-foreground text-xs [overflow-wrap:anywhere]"
          >
            {file
              ? t("fileUploadReplace", {
                  size:
                    file.size < 1024 * 1024
                      ? format.number(file.size, {
                          style: "unit",
                          unit: "byte",
                          unitDisplay: "narrow",
                        })
                      : t("analysisSize", {
                          size: format.number(file.size / (1024 * 1024), {
                            maximumFractionDigits: 2,
                          }),
                        }),
                })
              : t("fileUploadFormats", { formats, limit: maxSize })}
          </span>
        </button>
        {file && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute end-1 top-1"
            aria-label={t("fileUploadRemoveFor", { title: label })}
            title={t("removeFile")}
            disabled={disabled}
            onClick={() => {
              setError("");
              onFileChange(null);
              choose.current?.focus();
            }}
          >
            <X aria-hidden />
          </Button>
        )}
      </div>
      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
