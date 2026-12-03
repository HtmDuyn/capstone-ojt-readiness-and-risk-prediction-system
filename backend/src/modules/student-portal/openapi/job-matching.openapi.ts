export function describeJobMatching(spec: Record<string, any>) {
  spec.paths["/api/students/me/job-matches"] = {
    post: {
      tags: ["Sinh viên"],
      "x-roles": ["STUDENT"],
      security: [{ bearerAuth: [] }],
      summary:
        "Gemini đánh giá từng tiêu chí; backend áp dụng trọng số và trả top 5",
      description:
        "Cần CV hiện tại CONFIRMED và JD READY theo GEMINI_MODEL. Chỉ gửi thông tin nghề nghiệp, không gửi PDF/contact/GPA. Tối đa 100 vị trí mỗi lượt. Điểm thành phần 0–100, tổng có trọng số trả relevanceScore 0–1, không phải xác suất trúng tuyển. Bộ nhớ đệm điểm thành phần 30 phút theo sinh viên/hồ sơ/model/nội dung từng vị trí; đổi trọng số trong thời gian đó không gọi AI lại. Nhóm doanh nghiệp không khai báo bị loại; tổng điểm = tổng(score × weight) / tổng trọng số nhóm áp dụng. Trả effectiveWeights, applicableCriteria, criteriaContributions theo từng vị trí. Nếu mọi nhóm áp dụng có trọng số 0, không xếp hạng vị trí đó; status NO_WEIGHTED_POSITIONS nếu không còn vị trí nào. Không thay đổi điều kiện OJT.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              additionalProperties: false,
              required: ["windowId", "consent"],
              properties: {
                windowId: { type: "integer", minimum: 1 },
                consent: { type: "boolean", enum: [true] },
                weights: {
                  type: "object",
                  additionalProperties: false,
                  required: [
                    "requiredSkills",
                    "suitableMajors",
                    "preferredSkills",
                    "otherRequirements",
                  ],
                  description:
                    "Số nguyên 0–100, tổng 100. Mặc định 45/30/15/10: kỹ năng bắt buộc/chuyên ngành/kỹ năng ưu tiên/yêu cầu khác. Người dùng có thể thay đổi.",
                  properties: Object.fromEntries(
                    [
                      "requiredSkills",
                      "suitableMajors",
                      "preferredSkills",
                      "otherRequirements",
                    ].map((k) => [
                      k,
                      { type: "integer", minimum: 0, maximum: 100 },
                    ]),
                  ),
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description:
            "Top 5, criteriaScores, criteriaReasons, weights, relevanceScore",
        },
        400: { description: "Trọng số hoặc consent không hợp lệ" },
        409: { description: "CV chưa xác nhận hoặc nguồn thay đổi" },
        422: { description: "Vượt giới hạn đầu vào" },
        502: { description: "Gemini lỗi, không tạo kết quả giả" },
        503: { description: "Chưa cấu hình Gemini/schema" },
      },
    },
  };
  return spec;
}
