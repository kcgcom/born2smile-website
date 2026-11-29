import { EmergencyNoticeEditor } from "@/app/admin/(dashboard)/components/settings/EmergencyNoticeEditor";
import { HoursExceptionsEditor } from "@/app/admin/(dashboard)/components/settings/HoursExceptionsEditor";

export default function StaffClosureSettingsPage() {
  return (
    <div>
      <h1 className="mb-4 text-xl font-bold text-slate-900">휴진일 설정</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <EmergencyNoticeEditor />
        <HoursExceptionsEditor />
      </div>
    </div>
  );
}
