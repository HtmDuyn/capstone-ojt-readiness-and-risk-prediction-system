/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/students": {
 *       "get": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Search and filter students (ADMIN / ACADEMIC)",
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
 *             "name": "search",
 *             "in": "query",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
 *           {
 *             "name": "status",
 *             "in": "query",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
 *           {
 *             "name": "programId",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "cohortId",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "groupCode",
 *             "in": "query",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
 *           {
 *             "name": "enrollmentYear",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "name": "currentSemester",
 *             "in": "query",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 0,
 *               "maximum": 9
 *             }
 *           },
 *           {
 *             "name": "importedOnly",
 *             "in": "query",
 *             "description": "Only students included in a successful student account import.",
 *             "schema": {
 *               "type": "boolean",
 *               "default": false
 *             }
 *           },
 *           {
 *             "name": "importBatchId",
 *             "in": "query",
 *             "description": "Filter by the source account import batch ID (positive bigint string).",
 *             "schema": {
 *               "type": "string",
 *               "pattern": "^[1-9][0-9]*$"
 *             }
 *           },
 *           {
 *             "name": "order",
 *             "in": "query",
 *             "description": "Sort by student creation order before pagination.",
 *             "schema": {
 *               "type": "string",
 *               "enum": ["oldest", "newest"],
 *               "default": "oldest"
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
 *     "/api/students/{id}": {
 *       "get": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Student profile (staff or own student)",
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
 *         }
 *       },
 *       "patch": {
 *         "tags": [
 *           "Student academic records"
 *         ],
 *         "summary": "Update academic profile with reason",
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
 *                 "$ref": "#/components/schemas/StudentProfilePatch"
 *               }
 *             }
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const studentsOpenApi = true;
