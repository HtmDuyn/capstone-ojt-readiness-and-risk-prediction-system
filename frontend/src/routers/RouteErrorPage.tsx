import { useRouteError } from "react-router-dom";
import { isChunkLoadError } from "@/utils/chunkRecovery";

export function RouteErrorPage() {
  const error = useRouteError();
  const moduleLoadFailed = isChunkLoadError(error);

  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">Không thể mở trang</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">
          {moduleLoadFailed
            ? "Không tải được tài nguyên của trang. Hãy tải lại trang để thử lại."
            : "Đã xảy ra lỗi khi mở trang. Bạn có thể tải lại để thử lại."}
        </p>
        <button
          type="button"
          className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-slate-600 focus-visible:ring-offset-2"
          onClick={() => window.location.reload()}
        >
          Tải lại trang
        </button>
      </section>
    </main>
  );
}
