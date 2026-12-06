import { AdminLoadingSkeleton } from "./components/AdminLoadingSkeleton";

export default function AdminDashboardLoading() {
  return (
    <div role="status" aria-busy="true">
      <span className="sr-only">관리자 화면을 불러오는 중…</span>
      <AdminLoadingSkeleton variant="full" />
    </div>
  );
}
