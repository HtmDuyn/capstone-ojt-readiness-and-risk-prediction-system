/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/students/{id}/course-results": {
 *       "get": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "All actual attempts, including Block 3",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "name": "id",
 *             "in": "path",
 *             "required": true,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "page",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "default": 1
 *             }
 *           },
 *           {
 *             "name": "limit",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100,
 *               "default": 20
 *             }
 *           },
 *           {
 *             "name": "courseId",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "academicPeriodId",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "status",
 *             "in": "query",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "PASSED",
 *                 "FAILED",
 *                 "IN_PROGRESS",
 *                 "WITHDRAWN",
 *                 "RECOGNIZED"
 *               ]
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Success"
 *           },
 *           "400": {
 *             "description": "Invalid input"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role or ownership denied"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Duplicate result or idempotency conflict"
 *           },
 *           "422": {
 *             "description": "Import rejected atomically; inspect data.batchId and row errors"
 *           }
 *         }
 *       }
 *     },
 *     "/api/course-results/{id}": {
 *       "patch": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Correct result and retain reason in AuditLogs",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "name": "id",
 *             "in": "path",
 *             "required": true,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Success"
 *           },
 *           "400": {
 *             "description": "Invalid input"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Role or ownership denied"
 *           },
 *           "404": {
 *             "description": "Record not found"
 *           },
 *           "409": {
 *             "description": "Duplicate result or idempotency conflict"
 *           },
 *           "422": {
 *             "description": "Import rejected atomically; inspect data.batchId and row errors"
 *           }
 *         },
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/CourseResultPatch"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const course_resultsOpenApi = true;
