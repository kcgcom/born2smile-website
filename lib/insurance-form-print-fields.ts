import { CLINIC_BASE, CLINIC_INSURANCE_BASE, type ClinicInsuranceFields } from "./constants";

export const INSURANCE_PRINT_DEFAULTS = {
  clinicName: "서울본치과의원",
  doctorName: CLINIC_BASE.representative,
  licenseNumber: CLINIC_INSURANCE_BASE.licenseNumber,
  phone: CLINIC_INSURANCE_BASE.insurancePhone,
  institutionNumber: CLINIC_INSURANCE_BASE.institutionNumber,
  businessNumber: CLINIC_BASE.businessNumber,
};

export type InsurancePrintField = keyof typeof INSURANCE_PRINT_DEFAULTS;
export type InsurancePrintValues = Record<InsurancePrintField, string>;

type InsuranceClinicSource = Partial<
  { name: string; representative: string; businessNumber: string } & ClinicInsuranceFields
>;

export function buildInsurancePrintValues(clinic?: InsuranceClinicSource | null): InsurancePrintValues {
  if (!clinic) return { ...INSURANCE_PRINT_DEFAULTS };
  return {
    clinicName: typeof clinic.name === "string" ? clinic.name : INSURANCE_PRINT_DEFAULTS.clinicName,
    doctorName: typeof clinic.representative === "string" ? clinic.representative : INSURANCE_PRINT_DEFAULTS.doctorName,
    licenseNumber: typeof clinic.licenseNumber === "string" ? clinic.licenseNumber : INSURANCE_PRINT_DEFAULTS.licenseNumber,
    phone: typeof clinic.insurancePhone === "string" ? clinic.insurancePhone : INSURANCE_PRINT_DEFAULTS.phone,
    institutionNumber: typeof clinic.institutionNumber === "string" ? clinic.institutionNumber : INSURANCE_PRINT_DEFAULTS.institutionNumber,
    businessNumber: typeof clinic.businessNumber === "string" ? clinic.businessNumber : INSURANCE_PRINT_DEFAULTS.businessNumber,
  };
}

type PhonePart = "area" | "exchange" | "line" | "local" | "prefix";

// Each entry gives the text baseline and available width in PDF points from the top left.
export type InsurancePrintPosition = readonly [
  field: InsurancePrintField,
  x: number,
  baseline: number,
  width: number,
  phonePart?: PhonePart,
  anchor?: "middle",
];

const LINA_LIFE_POSITIONS: readonly InsurancePrintPosition[] = [
  ["clinicName", 107, 757, 92], ["doctorName", 291, 757, 62], ["licenseNumber", 431, 757, 114],
  ["phone", 115, 774, 28, "area", "middle"], ["phone", 156, 774, 30, "exchange", "middle"],
  ["phone", 198, 774, 34, "line", "middle"],
  ["institutionNumber", 291, 774, 76],
];

// Match the registered PDF bytes so a replacement form cannot inherit old positions.
const POSITIONS_BY_HASH = new Map<string, readonly InsurancePrintPosition[]>([
  // AIA생명
  ["0c31894c491472d7de95b9b2500bdda949bb807049d6941efb1bc45857e5e916", [
    ["clinicName", 153, 754.8, 104], ["doctorName", 382, 754.8, 104],
    ["phone", 153, 771.8, 104], ["licenseNumber", 382, 771.8, 104],
  ]],
  // AXA손해보험은 요양기관기호와 사업자번호를 한 칸에서 선택한다.
  ["023d5be41ca891f6a14dcc63353cd0086c5d7c62e3a522fe6de267edc9328d39", [
    ["clinicName", 146, 767.5, 46, undefined, "middle"],
    ["doctorName", 217.5, 767.5, 38, undefined, "middle"],
    ["licenseNumber", 304.5, 767.5, 88, undefined, "middle"],
    ["institutionNumber", 409.5, 767.5, 96, undefined, "middle"],
    ["phone", 481.1, 767.5, 12, "area", "middle"], ["phone", 493, 767.5, 44, "local"],
  ]],
  // DB손해보험
  ["33f98849d65042d0e41f85baa0cb84cc393c5b684d43bdb134f86cc7c287cc0b", [
    ["clinicName", 105, 761.2, 77], ["doctorName", 298, 761.2, 58], ["licenseNumber", 478, 761.2, 71],
    ["phone", 105, 777, 100],
  ]],
  // KB손해보험
  ["30debf4471c64f3fc0b8eec1934535d1e4a551e9058caab60827208c0a24373f", [
    ["clinicName", 86, 423, 110], ["doctorName", 297, 423, 80], ["licenseNumber", 471, 423, 94],
    ["phone", 97, 442, 23, "area", "middle"], ["phone", 136, 442, 38, "exchange", "middle"],
    ["phone", 184, 442, 38, "line", "middle"],
  ]],
  // 라이나손해보험
  ["921e5fcdce921e8034147445036abe98ab92b829781d480443896da59209c5aa", [
    ["clinicName", 195.5, 790, 90, undefined, "middle"],
    ["institutionNumber", 297.5, 790, 90, undefined, "middle"],
    ["phone", 399.5, 790, 90, undefined, "middle"],
    ["doctorName", 501.5, 790, 90, undefined, "middle"],
  ]],
  // 삼성화재
  ["e0009a087bf6d92e60f7697103fd888e6d0898c7bbb8992621fd0dfe40bac74c", [
    ["clinicName", 105, 725, 95], ["doctorName", 281, 725, 90], ["licenseNumber", 445, 725, 90],
    ["businessNumber", 105, 739, 116],
    ["phone", 293, 739, 18, "area", "middle"], ["phone", 311, 739, 74, "local"],
  ]],
  // 신한라이프
  ["a674914ff43213d00311055803f4ba19aadeb39be80ba36bff6bb57f7e5c8602", [
    ["clinicName", 111, 723, 128], ["doctorName", 373, 723, 126], ["institutionNumber", 111, 739.5, 182],
    ["licenseNumber", 373, 739.5, 126], ["phone", 111, 756, 182],
  ]],
  // 우체국보험
  ["6a539b5ebb81113ff19a2849248ce1b088a3ed9a2511e5e37b58afc0cf1c1710", [
    ["clinicName", 137, 693.5, 112], ["doctorName", 374, 693.5, 112], ["phone", 137, 712, 140],
    ["licenseNumber", 374, 712, 134], ["institutionNumber", 137, 730.5, 140],
  ]],
  // 하나생명
  ["074389dae1a4a1947f14fe3334055b14b8f18b530a453c482f8a955b09756955", [
    ["clinicName", 95, 717.5, 84], ["doctorName", 273, 717.5, 86], ["licenseNumber", 454, 717.5, 102],
    ["institutionNumber", 95, 737.5, 102], ["phone", 273, 737.5, 102],
  ]],
  // 현대해상
  ["8e7a5e4c71b34d98d49228e035976bd362b90b2fb5cc9f5caf9ab53925af893d", [
    ["clinicName", 110, 683, 95], ["doctorName", 327, 704, 188], ["licenseNumber", 307, 683, 96],
    ["phone", 490, 683, 40, "prefix", "middle"], ["phone", 534, 683, 36, "line", "middle"],
  ]],
  // 흥국화재
  ["2ea3fe8f1c10b38179519b1b73fdb3d9a3aa64e42e7ecb8265aab4cb01b3a0d2", [
    ["clinicName", 102, 763.5, 82], ["doctorName", 280, 763.5, 86], ["licenseNumber", 472, 763.5, 62],
    ["phone", 102, 786.5, 76],
  ]],
  // 라이나생명 충전·크라운과 임플란트·브릿지·틀니
  ["d3c6e76f879d9964297852902d92d69118335adc9bb17d57f5ed2a47552c3d8d", LINA_LIFE_POSITIONS],
  ["8d351cc087abfe37199bc038cac08987b44fe9cb31c9bad465b4b910d64ccddc", LINA_LIFE_POSITIONS],
]);

export async function getInsurancePrintPositions(pdf: ArrayBuffer): Promise<readonly InsurancePrintPosition[]> {
  if (!globalThis.crypto?.subtle) return [];
  const digest = await crypto.subtle.digest("SHA-256", pdf);
  const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return POSITIONS_BY_HASH.get(hash) ?? [];
}

export function splitInsurancePrintPhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  const areaLength = digits.startsWith("02") ? 2 : 3;
  const area = digits.slice(0, areaLength);
  const exchange = digits.slice(areaLength, -4);
  const line = digits.slice(-4);
  if (!/^\d{3,4}$/.test(exchange) || !/^[\d()\s-]+$/.test(phone)) return null;
  return { area, exchange, line, local: `${exchange}-${line}`, prefix: `${area}-${exchange}` };
}
