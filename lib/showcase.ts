import type {
  ImageSettings,
  ProjectReport,
  ReportCategory,
} from "@/app/analyze/report";
import { isHistoryID } from "@/lib/history-routes";

export type ShowcaseVersion = {
  id: string;
  version: string;
  notes: string;
  created_at: string;
  report?: ProjectReport;
  category_labels?: Record<string, ReportCategory>;
  settings?: ImageSettings;
  image_url: string;
};

export type ShowcaseSummary = {
  id: string;
  title: string;
  description: string;
  project_url: string;
  published: boolean;
  created_at: string;
  updated_at: string;
};

export type Showcase = ShowcaseSummary & { versions: ShowcaseVersion[] };

export function publicShowcasePath(id: string) {
  return `/showcase/p/${encodeURIComponent(id)}`;
}

export function publicShowcaseAPI(id: string) {
  return `/api/showcase/${encodeURIComponent(id)}`;
}

export function showcaseIntroCardPath(id: string) {
  return `${publicShowcaseAPI(id)}/card.svg`;
}

export function showcaseLatestReportPath(id: string) {
  return `${publicShowcaseAPI(id)}/latest.svg`;
}

export function showcaseEditorPath(id: string, reportId?: string) {
  const path = `/showcase/edit/${encodeURIComponent(id)}`;
  return reportId
    ? `${path}?report=${encodeURIComponent(reportId)}#versions`
    : path;
}

export function showcaseReportID(input: string | string[] | undefined) {
  return typeof input === "string" && isHistoryID(input) ? input : undefined;
}

export function showcaseMarkdownLink(
  title: string,
  image: string,
  page: string,
) {
  const label = title.replace(/[\\\[\]]/g, "\\$&").replace(/[\r\n]/g, " ");
  return `[![${label}](${image})](${page})`;
}
