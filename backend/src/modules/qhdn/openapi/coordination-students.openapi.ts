
/**
 * @swagger
 * /api/qhdn/coordination-students:
 *   get:
 *     tags: [QHDN core]
 *     summary: Danh sách điều phối theo sinh viên và kỳ OJT, bao gồm lịch sử
 *     description: Danh mục kỳ và hồ sơ điều phối chỉ gồm kỳ đang diễn ra và kỳ đã đóng. Mỗi sinh viên xuất hiện một lần trong mỗi kỳ. Kỳ đã đóng chỉ cho xem.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: ojtSemesterId
 *         schema: { type: integer, minimum: 1 }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *     responses:
 *       '200':
 *         description: success và data chứa items, total, page, limit, semesters, semesterBoards. Trạng thái doanh nghiệp lấy từ lần điều phối mới nhất của đúng sinh viên/kỳ. Giá trị bulkCoordinationBlockedReason là null khi hồ sơ có thể được chọn để điều phối hàng loạt.
 *       '403':
 *         description: Chỉ ADMIN và OJT_COORD được truy cập.
 */
