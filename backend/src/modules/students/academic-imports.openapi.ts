/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/course-result-imports/preview": {
 *       "post": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Validate rows without writing",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [],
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
 *                 "$ref": "#/components/schemas/CourseResultImport"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "/api/course-result-imports/commit": {
 *       "post": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Atomically import results and persist history",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [],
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
 *                 "$ref": "#/components/schemas/CourseResultImport"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     },
 *     "/api/academic-imports": {
 *       "get": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Student / result import history",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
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
 *             "name": "kind",
 *             "in": "query",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "STUDENT",
 *                 "COURSE_RESULT",
 *                 "CURRICULUM"
 *               ]
 *             }
 *           },
 *           {
 *             "name": "status",
 *             "in": "query",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "COMPLETED",
 *                 "REJECTED",
 *                 "FAILED"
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
 *     }
 *   }
 * }
 */
export const academic_importsOpenApi = true;
