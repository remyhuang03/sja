import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ui");

  return {
    title: t("sjaPrivacyPolicy"),
  };
}

export default function Page() {
  const t = useTranslations("ui");
  const help = useTranslations("help");
  const sharing = useTranslations("sharing");

  return (
    <div className="mx-auto max-w-3xl space-y-4 px-5 py-12 sm:py-16 [&_h1]:mb-7 [&_h1]:border-b [&_h1]:pb-5 [&_h1]:text-4xl [&_h1]:font-semibold [&_h1]:tracking-tight [&_h2]:pt-5 [&_h2]:text-xl [&_h3]:pt-2 [&_p]:leading-7">
      <p className="text-muted-foreground text-sm">
        {t("effectiveDateSeptember82023")}
      </p>

      <p className="text-muted-foreground text-sm">{help("privacyUpdated")}</p>
      <h1>{t("sjaPrivacyPolicy")}</h1>

      <p>{t("sjaAnalyzerValuesAndProtectsYourPersonalInformation")}</p>
      <p>{t("thisPolicyAppliesToAccessThroughSjaRemyaTop")}</p>
      <p>{t("readAndUnderstandAllProvisionsBeforeAcceptingThisPolicy")}</p>
      <p>{t("usingOrContinuingToUseTheAnalyzerIndicatesConsent")}</p>
      <p>{t("ifYouDoNotAgreeToTheCollectionOf")}</p>
      <p>{t("ifYouAreUnder18ReadThisPolicyWith")}</p>
      <h2>{t("1PurposesOfInformationCollection")}</h2>
      <h3>{t("11AnalysisAndServiceImprovement")}</h3>
      <p>{t("projectRetention")}</p>

      <h3>{t("12UserExperience")}</h3>
      <p>{t("cookiesAndOtherLocalStorageMayBeUsedTo")}</p>
      <p>{sharing("measurement")}</p>
      <p>{help("privacyAccounts")}</p>
      <p>{help("privacyGuides")}</p>

      <h3>{t("13OtherInformationRequiredByApplicableLawsAnd")}</h3>

      <h2>{t("2Contact")}</h2>
      <p>{t("forPersonalInformationInquiriesContactMeRemyaTop")}</p>
    </div>
  );
}
