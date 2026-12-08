import React from "react";
import { educationTableScrollClass, educationTableClass, educationTableHeaderCellClass, educationTableCellClass, educationTableCodeClass } from './EducationTableUi';
import { CheckCircle2, Download, FileSpreadsheet, RefreshCw, Upload, X } from "lucide-react";
import { curriculumService } from '@/services/educationService';
import { friendlyErrorMessage } from '@/utils/shared/friendlyError';
import { notifyEducation } from '@/utils/education/educationToast';
import { groupCurriculumCombos, curriculumEntryKindLabel } from '@/utils/education/curriculumDisplay';
import type { CurriculumDetail, CurriculumImportPayload, CurriculumImportPreviewResponse, Major } from '@/types/education/curriculum.types';
import { educationPanelClass, educationPrimaryButtonClass, educationSecondaryButtonClass, educationSectionHeaderClass, educationTableHeadClass, educationTableRowClass } from './EducationWorkspaceUi';
import { EducationDialogPortal } from './EducationDialogPortal';
import { educationDialogBackdropClass, educationDialogPanelClass, educationDialogHeaderClass, educationDialogBodyClass, educationDialogFooterClass, educationDialogCloseClass, educationDialogTitleClass, educationFormSectionClass, educationFormHintClass } from './EducationFormUi';
import { EducationNotice, LoadingState } from './EducationUi';

/* =========================================================
   TYPES
   ========================================================= */

interface CurriculumImportActionsProps {
  majors: Major[];

  selectedMajorCode: string | null;

  curriculumDetail: CurriculumDetail | null;

  onCommitted?: () => void;
}

export const CurriculumImportActions:
  React.FC<
    CurriculumImportActionsProps
  > = ({
    majors,
    selectedMajorCode,
    curriculumDetail,
    onCommitted,
  }) => {
    const [
      isOpen,
      setIsOpen,
    ] =
      React.useState(false);

    const [
      file,
      setFile,
    ] =
      React.useState<File | null>(
        null,
      );

    const [
      payload,
      setPayload,
    ] =
      React.useState<CurriculumImportPayload | null>(
        null,
      );

    const [
      preview,
      setPreview,
    ] =
      React.useState<
        CurriculumImportPreviewResponse["data"] | null
      >(null);

    const [
      isChecking,
      setIsChecking,
    ] =
      React.useState(false);

    const [
      isCommitting,
      setIsCommitting,
    ] =
      React.useState(false);

    const [
      message,
      setMessage,
    ] =
      React.useState<{
        type:
          | "success"
          | "error";

        text: string;
      } | null>(null);

    const inputRef =
      React.useRef<HTMLInputElement | null>(
        null,
      );

    /* =====================================================
       RESET
       ===================================================== */

    const resetImport =
      () => {
        setFile(null);

        setPayload(null);

        setPreview(null);

        setMessage(null);

        if (
          inputRef.current
        ) {
          inputRef.current.value =
            "";
        }
      };

    const openModal =
      () => {
        resetImport();

        setIsOpen(true);
      };

    const closeModal =
      () => {
        if (
          isChecking ||
          isCommitting
        ) {
          return;
        }

        resetImport();

        setIsOpen(false);
      };

    /* =====================================================
       DOWNLOAD TEMPLATE
       ===================================================== */

    const [downloadingTemplate, setDownloadingTemplate] = React.useState(false);

    const handleDownloadTemplate = async () => {
      setDownloadingTemplate(true);
      try {
        const { downloadCurriculumTemplate } = await import('@/utils/education/curriculumTemplateWorkbook');
        downloadCurriculumTemplate();
        notifyEducation('Đã tải file mẫu chương trình đào tạo.');
      } catch (error) {
        notifyEducation(friendlyErrorMessage(error, 'Không tải được file mẫu. Vui lòng thử lại.'), 'error');
      } finally {
        setDownloadingTemplate(false);
      }
    };

    const handleFileChange =
      (
        event: React.ChangeEvent<HTMLInputElement>,
      ) => {
        const selectedFile =
          event.target.files?.[0];

        if (!selectedFile) {
          return;
        }

        const lowerName =
          selectedFile.name.toLowerCase();

        if (
          !lowerName.endsWith(
            ".xlsx",
          ) &&
          !lowerName.endsWith(
            ".xls",
          )
        ) {
          setMessage({
            type: "error",

            text:
              "Chỉ hỗ trợ file Excel .xlsx hoặc .xls.",
          });

          event.target.value =
            "";

          return;
        }

        setFile(
          selectedFile,
        );

        /*
         * Đổi file → preview cũ không còn hợp lệ.
         */
        setPayload(null);

        setPreview(null);

        setMessage(null);
      };

    /* =====================================================
       PREVIEW
       ===================================================== */

    const handlePreview =
      async () => {
        if (!file) {
          setMessage({
            type: "error",

            text:
              "Vui lòng chọn file Excel trước.",
          });

          return;
        }

        setIsChecking(true);

        setMessage(null);

        setPayload(null);

        setPreview(null);

        try {
          const { createCurriculumWorkbookTools } = await import('@/utils/education/curriculumImportWorkbook');
          const { parseWorkbook } = createCurriculumWorkbookTools(
            majors, selectedMajorCode, curriculumDetail,
          );
          const parsedPayload =
            await parseWorkbook(
              file,
            );

          /*
           * Payload này được giữ nguyên.
           * Service đối chiếu đúng payload này
           * rồi commit bằng ID BE trả về khi kiểm tra.
           */
          setPayload(
            parsedPayload,
          );

          const response =
            await curriculumService.previewCurriculumImport(
              parsedPayload,
            );

          setPreview(
            response.data,
          );

          if (
            response.data.canCommit
          ) {
            setMessage({
              type:
                "success",

              text:
                "Dữ liệu hợp lệ và có thể nhập vào hệ thống.",
            });
          } else {
            setMessage({
              type: "error",

              text:
                "Dữ liệu chưa đủ điều kiện để nhập. Vui lòng kiểm tra các mục được đánh dấu bên dưới.",
            });
          }
        } catch (error) {
          setMessage({
            type: "error",

            text:
              friendlyErrorMessage(error, "Không thể kiểm tra dữ liệu nhập. Vui lòng thử lại."),
          });
        } finally {
          setIsChecking(
            false,
          );
        }
      };

    /* =====================================================
       COMMIT
       ===================================================== */

    const handleCommit =
      async () => {
        if (
          !payload ||
          !preview?.canCommit
        ) {
          return;
        }

        setIsCommitting(
          true,
        );

        setMessage(null);

        try {
          /*
           * Quan trọng:
           * Service lấy ID đã kiểm tra cho đúng payload,
           * gửi PATCH status COMMITTED và giữ ID khi thử lại.
           */
          await curriculumService.commitCurriculumImport(
            payload,
          );

          setIsOpen(false);
          resetImport();
          notifyEducation('Đã nhập chương trình đào tạo vào hệ thống.');
          onCommitted?.();
        } catch (error) {
          setMessage({
            type: "error",

            text:
              friendlyErrorMessage(error, "Không thể nhập chương trình đào tạo. Vui lòng thử lại."),
          });
        } finally {
          setIsCommitting(
            false,
          );
        }
      };

    /* =====================================================
       RENDER
       ===================================================== */

    return (
      <>
        {/* ============================
            ACTION BUTTONS
            ============================ */}

        <button
          type="button"
          disabled={downloadingTemplate}
          onClick={
            handleDownloadTemplate
          }
          className={`${educationSecondaryButtonClass} w-full sm:w-auto`}
        >
          <Download
            size={17}
          />

          Tải file mẫu
        </button>

        <button
          type="button"
          onClick={
            openModal
          }
          className={`${educationPrimaryButtonClass} w-full sm:w-auto`}
        >
          <Upload
            size={17}
          />

          Import dữ liệu
        </button>

        {/* ============================
            MODAL
            ============================ */}

        {isOpen && (
          <EducationDialogPortal>
          <div className={educationDialogBackdropClass}>
            <div role="dialog" aria-modal="true" aria-labelledby="curriculum-import-title" aria-describedby="curriculum-import-description" className={`${educationDialogPanelClass} max-w-4xl`}>
              {/* HEADER */}

              <div className={educationDialogHeaderClass}>
                <div>
                  <h3 id="curriculum-import-title" className={educationDialogTitleClass}>
                    Import chương trình đào tạo
                  </h3>

                  <p id="curriculum-import-description" className={`${educationFormHintClass} mt-1`}>
                    Kiểm tra dữ liệu Excel trước khi nhập chính thức vào hệ thống.
                  </p>
                </div>

                <button
                  type="button"
                  aria-label="Đóng import chương trình đào tạo"
                  onClick={
                    closeModal
                  }
                  disabled={
                    isChecking ||
                    isCommitting
                  }
                  className={educationDialogCloseClass}
                >
                  <X
                    size={20}
                  />
                </button>
              </div>

              <div className={`${educationDialogBodyClass} space-y-6`}>
                {/* FILE UPLOAD */}

                <div className={`${educationFormSectionClass} border-dashed text-center`}>
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
                    <FileSpreadsheet
                      size={24}
                    />
                  </div>

                  <h4 className="mt-4 font-semibold text-slate-800">
                    Chọn file chương trình đào tạo
                  </h4>

                  <p className="mt-1 text-sm text-slate-500">
                    Hỗ trợ Excel (.xlsx, .xls)
                  </p>

                  <input
                    ref={
                      inputRef
                    }
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={
                      handleFileChange
                    }
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      inputRef.current?.click()
                    }
                    disabled={
                      isChecking ||
                      isCommitting
                    }
                    className={`${educationPrimaryButtonClass} mt-4`}
                  >
                    <Upload
                      size={17}
                    />

                    Chọn file
                  </button>

                  {file && (
                    <div className="mx-auto mt-4 max-w-lg rounded-xl border border-slate-200 bg-white px-4 py-3 text-left">
                      <p className="break-words text-sm font-semibold text-slate-700">
                        {file.name}
                      </p>

                      <p className={`${educationFormHintClass} mt-1`}>
                        {(
                          file.size /
                          1024
                        ).toFixed(
                          1,
                        )}{" "}
                        KB
                      </p>
                    </div>
                  )}
                </div>

                {/* TEMPLATE INFO */}

                <EducationNotice tone="info" title="File mẫu gồm 7 sheet">
                  <p className="mt-1 text-sm leading-6 text-blue-700">
                    01_Curriculum,
                    02_Courses,
                    03_Prerequisites,
                    04_Combos,
                    05_ComboCourses,
                    06_ChoiceGroups và
                    07_Equivalences.
                    Các sheet không có dữ liệu vẫn giữ nguyên hàng tiêu đề.
                  </p>
                  <p className="mt-2 text-sm leading-6 text-blue-700">
                    Chuyên ngành lấy theo bộ lọc hiện tại; tổng tín chỉ được tính từ danh sách môn. Thang GPA được tự điền theo khung đang chọn hoặc dùng giá trị mặc định.
                  </p>
                </EducationNotice>

                {/* MESSAGE */}

                {message && <EducationNotice tone={message.type === 'success' ? 'success' : 'error'}>{message.text}</EducationNotice>}
                {(isChecking || isCommitting) && <LoadingState compact title={isChecking ? 'Đang kiểm tra dữ liệu...' : 'Đang nhập chương trình đào tạo...'} />}

                {/* PREVIEW */}

                {preview &&
                  payload && (
                    <div className="space-y-6">
                      <div className={educationFormSectionClass}>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h4 className="font-semibold text-slate-800">
                              Kết quả kiểm tra
                            </h4>

                            <p className="mt-1 text-sm text-slate-500">
                              Dữ liệu dưới đây đã được kiểm tra và chuẩn hóa.
                            </p>
                          </div>

                          {preview.canCommit ? (
                            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                              Có thể nhập dữ liệu
                            </span>
                          ) : (
                            <span className="rounded-full bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700">
                              Chưa thể nhập
                            </span>
                          )}
                        </div>

                        {/* COUNTS */}

                        <div className="mt-5 grid gap-3 sm:grid-cols-3">
                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                            <p className="text-xs font-medium text-slate-500">
                              Môn học
                            </p>

                            <p className="mt-1 text-xl font-bold text-slate-900">
                              {
                                preview.courseCount
                              }
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                            <p className="text-xs font-medium text-slate-500">
                              Tổng combo
                            </p>

                            <p className="mt-1 text-xl font-bold text-slate-900">
                              {
                                preview.comboCount
                              }
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                            <p className="text-xs font-medium text-slate-500">
                              Nhóm tiên quyết
                            </p>

                            <p className="mt-1 text-xl font-bold text-slate-900">
                              {
                                preview.prerequisiteGroupCount
                              }
                            </p>
                          </div>

                        </div>
                      </div>

                      {payload.combos.length > 0 && (
                        <div className={educationFormSectionClass}>
                          <h4 className="font-semibold text-slate-800">Số lượng combo theo nhóm</h4>
                          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {groupCurriculumCombos(payload.combos).map(group => (
                              <div key={group.prefix} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                                <p className="text-sm font-medium text-slate-600">{group.label}</p>
                                <p className="mt-1 text-xl font-bold text-slate-900">{group.items.length}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* CURRICULUM INFO */}

                      <div className={educationFormSectionClass}>
                        <h4 className="font-semibold text-slate-800">
                          Thông tin chương trình
                        </h4>

                        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                          <div className="min-w-0">
                            <p className="text-xs text-slate-400">
                              Mã chương trình
                            </p>

                            <p className="mt-1 break-all font-semibold text-slate-700">
                              {
                                preview.normalized.curriculum.code
                              }
                            </p>
                          </div>


                          <div className="min-w-0 md:col-span-2">
                            <p className="text-xs text-slate-400">
                              Tên chương trình
                            </p>

                            <p className="mt-1 break-words font-semibold text-slate-700">
                              {
                                preview.normalized.curriculum.name
                              }
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-400">
                              Tổng tín chỉ
                            </p>

                            <p className="mt-1 font-semibold text-slate-700">
                              {
                                preview.normalized.curriculum.totalCredits
                              }
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-400">Ngưỡng điểm đạt OJT</p>
                            <p className="mt-1 font-semibold text-slate-700">
                              {preview.normalized.curriculum.ojtPassScore}/10
                            </p>
                          </div>

                        </div>
                      </div>

                      {/* COURSE PREVIEW */}

                      <div className={educationPanelClass}>
                        <div className={educationSectionHeaderClass}>
                          <h4 className="font-semibold text-slate-800">
                            Danh sách môn trong khung
                          </h4>
                        </div>

                        <div className={`${educationTableScrollClass} max-h-[320px] overflow-y-auto`} role="region" tabIndex={0} aria-label="Xem trước môn học trong khung chương trình">
                          <table className={`${educationTableClass} min-w-[1040px] table-fixed`}>
                            <caption className="sr-only">Xem trước môn học trong khung chương trình</caption>
                            <colgroup><col className="w-[14%]" /><col className="w-[28%]" /><col className="w-[10%]" /><col className="w-[9%]" /><col className="w-[15%]" /><col className="w-[24%]" /></colgroup>
                            <thead className={`${educationTableHeadClass} sticky top-0 z-10`}>
                              <tr>
                                <th scope="col" className={`${educationTableHeaderCellClass} text-left align-middle`}>
                                  Mã môn
                                </th>

                                <th scope="col" className={`${educationTableHeaderCellClass} text-left align-middle`}>
                                  Tên môn
                                </th>

                                <th scope="col" className={`${educationTableHeaderCellClass} text-center align-middle`}>
                                  Kỳ
                                </th>

                                <th scope="col" className={`${educationTableHeaderCellClass} text-center align-middle`}>
                                  Tín chỉ
                                </th>

                                <th scope="col" className={`${educationTableHeaderCellClass} text-left align-middle`}>
                                  Loại
                                </th>
                                <th scope="col" className={`${educationTableHeaderCellClass} text-left align-middle`}>
                                  Môn tiên quyết
                                </th>
                              </tr>
                            </thead>

                            <tbody className="divide-y divide-slate-100">
                              {(['COURSE', 'ELECTIVE_SLOT'] as const).map(kind => {
                                const rows = payload.courses
                                  .map((course, index) => ({ course, index }))
                                  .filter(({ course }) => course.entryKind === kind && !payload.combos.some(combo => combo.code.trim().toUpperCase() === course.courseCode?.trim().toUpperCase()));
                                const label = curriculumEntryKindLabel(kind);
                                if (!rows.length) return null;
                                return <React.Fragment key={kind}>
                                  <tr className="bg-slate-100">
                                    <th colSpan={6} scope="rowgroup" className={`${educationTableHeaderCellClass} text-left text-sm text-slate-700`}>
                                      {label} ({rows.length})
                                    </th>
                                  </tr>
                                  {rows.map(({ course, index }) => {
                                    const normalized = preview.normalized.courses[index];
                                    const prerequisites = payload.prerequisites.filter(group =>
                                      payload.courseRefs[String(group.courseId)]?.toLowerCase() === course.courseCode?.toLowerCase(),
                                    );
                                    return (
                                      <tr key={`${course.courseCode}-${index}`} className={educationTableRowClass}>
                                        <td className={`${educationTableCellClass} break-words align-top font-semibold text-slate-700`}><span className={educationTableCodeClass}>{course.courseCode}</span></td>
                                        <td className={`${educationTableCellClass} break-words align-top text-slate-700`}>{normalized?.name ?? '—'}</td>
                                        <td className={`${educationTableCellClass} text-center align-top tabular-nums text-slate-600`}>{course.semester}</td>
                                        <td className={`${educationTableCellClass} text-center align-top tabular-nums text-slate-600`}>{course.credits}</td>
                                        <td className={`${educationTableCellClass} break-words align-top text-xs text-slate-600`}>{label}</td>
                                        <td className={`${educationTableCellClass} break-words align-top text-xs text-slate-600`}>
                                          {prerequisites.length
                                            ? prerequisites.map(group => group.prerequisiteCourseIds.map(id => payload.courseRefs[String(id)] ?? `ID ${id}`).join(' or ')).join(', ')
                                            : '—'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </React.Fragment>;
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {payload.combos.length > 0 && (
                        <div className={educationFormSectionClass}>
                          <h4 className="font-semibold text-slate-800">Chi tiết combo</h4>
                          <div className="mt-4 space-y-4">
                            {groupCurriculumCombos(payload.combos).map(group => (
                              <section key={group.prefix}>
                                <h5 className="text-sm font-semibold text-slate-800">{group.label}</h5>
                                <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                                  {group.items.map(combo => (
                                    <li key={combo.code} className="break-words">
                                      <span className="inline-flex max-w-full whitespace-normal break-all rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-600">{combo.code}</span>
                                      <span className="ml-2">{combo.name}</span>
                                    </li>
                                  ))}
                                </ul>
                              </section>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
              </div>

              {/* FOOTER */}

              <div className={`${educationDialogFooterClass} sm:flex-wrap`}>
                <button
                  type="button"
                  onClick={
                    closeModal
                  }
                  disabled={
                    isChecking ||
                    isCommitting
                  }
                  className={educationSecondaryButtonClass}
                >
                  Hủy
                </button>

                <button
                  type="button"
                  onClick={
                    handlePreview
                  }
                  disabled={
                    !file ||
                    isChecking ||
                    isCommitting
                  }
                  className={educationPrimaryButtonClass}
                >
                  {isChecking ? (
                    <>
                      <RefreshCw
                        size={17}
                        className="animate-spin"
                      />

                      Đang kiểm tra...
                    </>
                  ) : (
                    <>
                      <Upload
                        size={17}
                      />

                      Kiểm tra dữ liệu
                    </>
                  )}
                </button>

                {preview && (
                  <button
                    type="button"
                    onClick={
                      handleCommit
                    }
                    disabled={
                      !preview.canCommit ||
                      !payload ||
                      isChecking ||
                      isCommitting
                    }
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isCommitting ? (
                      <>
                        <RefreshCw
                          size={17}
                          className="animate-spin"
                        />

                        Đang nhập...
                      </>
                    ) : (
                      <>
                        <CheckCircle2
                          size={17}
                        />

                        Xác nhận nhập dữ liệu
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
          </EducationDialogPortal>
        )}
      </>
    );
  };
