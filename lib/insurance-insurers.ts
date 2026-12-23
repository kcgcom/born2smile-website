import { z } from "zod/v4";
import {
  getSiteInsuranceInsurers,
  getSiteInsuranceInsurersDraft,
  updateSiteInsuranceInsurers,
} from "./site-config-supabase";
import { isSupabaseTimeoutError } from "./supabase-errors";

export const insurerFormSummarySchema = z.object({
  title: z.string().trim().min(1).max(120),
  officialUrl: z.string().trim().url().nullable(),
});

export const insurerDirectoryItemSchema = z.object({
  insurer: z.string().trim().min(1).max(80),
  forms: z.array(insurerFormSummarySchema).min(1).max(20),
});

export const insurerDirectorySchema = z.array(insurerDirectoryItemSchema).max(100);

export type InsurerFormInfo = z.infer<typeof insurerDirectoryItemSchema>;

export const DEFAULT_INSURERS_IN_CLINIC: InsurerFormInfo[] = [
  {
    insurer: "삼성화재",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.samsungfire.com/v2/html/customer/13/G_030_010_010.html",
      },
    ],
  },
  {
    insurer: "현대해상",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.hi.co.kr/serviceAction.do?menuId=100631",
      },
    ],
  },
  {
    insurer: "DB손해보험",
    forms: [
      {
        title: "치아보험 전용 치료확인서",
        officialUrl: "https://www.idbins.com/pc/bizxpress/ct/dc/FWCUSV1301.shtm",
      },
    ],
  },
  {
    insurer: "KB손해보험",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.kbinsure.co.kr/ceo/CG604010311.ec",
      },
    ],
  },
  {
    insurer: "라이나생명",
    forms: [
      {
        title: "치과치료확인서 (임플란트·브릿지·틀니)",
        officialUrl: "https://www.lina.co.kr/cms/upload/upload/docs/claim/exam/A0294.pdf",
      },
      {
        title: "치과치료확인서 (충전·크라운)",
        officialUrl: "https://www.lina.co.kr/cms/upload/upload/docs/claim/exam/A0294.pdf",
      },
    ],
  },
  {
    insurer: "라이나손해보험",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.chubb.com/kr-kr/claims/dental-insurance.html",
      },
    ],
  },
  {
    insurer: "AIA생명",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.aia.co.kr/ko/customer-support/customer-guide/forms/claims.html",
      },
    ],
  },
  {
    insurer: "AXA손해보험",
    forms: [
      {
        title: "치과 치료확인서",
        officialUrl: "https://www.axa.co.kr/AsianPlatformInternet/doc/internet/dental_treatment_verification.pdf",
      },
    ],
  },
  {
    insurer: "신한라이프",
    forms: [
      {
        title: "치아치료확인서",
        officialUrl: "https://www.shinhanlife.co.kr/hp/cdhf0020t02.do",
      },
    ],
  },
  {
    insurer: "우체국보험",
    forms: [
      {
        title: "치과 진료확인서",
        officialUrl: "https://m.epostlife.go.kr/PYIMRD0002.do",
      },
    ],
  },
  {
    insurer: "하나생명",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://hanalife.co.kr/csc/accidentGuideRenew/accidentReason_5.do",
      },
    ],
  },
  {
    insurer: "흥국화재",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.heungkukfire.co.kr/FRW/helpdesk/docInfoTemplate.do",
      },
    ],
  },
];

export async function readInsuranceInsurers(): Promise<InsurerFormInfo[]> {
  try {
    const item = await getSiteInsuranceInsurers();
    if (item == null) return DEFAULT_INSURERS_IN_CLINIC;
    const parsed = insurerDirectorySchema.safeParse(item);
    return parsed.success && parsed.data.length > 0
      ? parsed.data
      : DEFAULT_INSURERS_IN_CLINIC;
  } catch {
    return DEFAULT_INSURERS_IN_CLINIC;
  }
}

function normalizeInsuranceInsurers(value: unknown): InsurerFormInfo[] | null {
  const parsed = insurerDirectorySchema.safeParse(value);
  if (!parsed.success) return null;
  return parsed.data.map((item) => ({
    insurer: item.insurer,
    forms: item.forms.map((form) => ({
      title: form.title,
      officialUrl: form.officialUrl,
    })),
  }));
}

function areInsuranceInsurersEqual(a: InsurerFormInfo[], b: InsurerFormInfo[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, i) => {
    const other = b[i];
    if (item.insurer !== other.insurer || item.forms.length !== other.forms.length) {
      return false;
    }
    return item.forms.every(
      (form, j) => form.title === other.forms[j].title && form.officialUrl === other.forms[j].officialUrl,
    );
  });
}

export async function publishInsuranceInsurers(
  items: InsurerFormInfo[],
): Promise<{ changed: boolean }> {
  const normalizedItems = normalizeInsuranceInsurers(items) ?? items;

  let existingRaw: unknown;
  let hasExisting = false;
  try {
    existingRaw = await getSiteInsuranceInsurersDraft();
    hasExisting = existingRaw !== null;
  } catch (error) {
    if (isSupabaseTimeoutError(error)) {
      throw error;
    }
    hasExisting = false;
  }

  if (hasExisting) {
    const normalizedExisting = normalizeInsuranceInsurers(existingRaw);
    if (normalizedExisting && areInsuranceInsurersEqual(normalizedExisting, normalizedItems)) {
      return { changed: false };
    }
  }

  await updateSiteInsuranceInsurers(normalizedItems, "clinic-ops@internal");
  return { changed: true };
}
