/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/academic-years": {
 *       "get": {
 *         "tags": [
 *           "Academic Management"
 *         ],
 *         "summary": "List academic-years with pagination",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "in": "query",
 *             "name": "page",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "default": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "limit",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 100,
 *               "default": 20
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "search",
 *             "schema": {
 *               "type": "string",
 *               "maxLength": 100
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "status",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "PLANNED",
 *                 "ACTIVE",
 *                 "CLOSED",
 *                 "ARCHIVED"
 *               ]
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "success, items, page, limit, total"
 *           },
 *           "400": {
 *             "description": "Invalid JSON, date, identifier or enum"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "ADMIN or ACADEMIC required; change temporary password first"
 *           },
 *           "404": {
 *             "description": "Record or referenced cohort/group not found"
 *           },
 *           "409": {
 *             "description": "Duplicate code, invalid calendar, or existing history conflict"
 *           }
 *         }
 *       },
 *       "post": {
 *         "tags": [
 *           "Academic Management"
 *         ],
 *         "summary": "Create academic year and Spring, Summer, Fall semesters together",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/AcademicYearCreate"
 *               }
 *             }
 *           }
 *         },
 *         "responses": {
 *           "201": {
 *             "description": "data contains year, semesters in chronological order, and revision.",
 *             "content": {
 *               "application/json": {
 *                 "schema": {
 *                   "type": "object",
 *                   "properties": {
 *                     "success": {
 *                       "type": "boolean"
 *                     },
 *                     "data": {
 *                       "type": "object",
 *                       "required": [
 *                         "year",
 *                         "semesters",
 *                         "revision"
 *                       ],
 *                       "properties": {
 *                         "year": {
 *                           "type": "object",
 *                           "additionalProperties": true
 *                         },
 *                         "semesters": {
 *                           "type": "array",
 *                           "minItems": 3,
 *                           "maxItems": 3,
 *                           "items": {
 *                             "type": "object",
 *                             "additionalProperties": true
 *                           }
 *                         },
 *                         "revision": {
 *                           "type": "string"
 *                         }
 *                       }
 *                     }
 *                   }
 *                 }
 *               }
 *             }
 *           },
 *           "400": {
 *             "description": "Invalid JSON, date, identifier or enum"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "ADMIN or ACADEMIC required; change temporary password first"
 *           },
 *           "404": {
 *             "description": "Record or referenced cohort/group not found"
 *           },
 *           "409": {
 *             "description": "Duplicate code, invalid calendar, or existing history conflict"
 *           }
 *         },
 *         "description": "ACADEMIC/ADMIN. Send yearCode and optional Block 10 and Block 3 dates for Spring, Summer and Fall in that order. Each Block 3 must fit within its parent semester. 2026-2027 creates SPRING2026 (Jan-Apr), SUMMER2026 (May-Aug), FALL2026 (Sep-Dec). One transaction: any failure rolls back the year and all semesters. startDate, endDate and status are generated by the server."
 *       }
 *     },
 *     "/api/academic-years/{id}": {
 *       "patch": {
 *         "tags": [
 *           "Academic Management"
 *         ],
 *         "summary": "Partially update AcademicYear",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "in": "path",
 *             "name": "id",
 *             "required": true,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 2147483647
 *             }
 *           }
 *         ],
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "$ref": "#/components/schemas/AcademicYearPatch"
 *               }
 *             }
 *           }
 *         },
 *         "responses": {
 *           "200": {
 *             "description": "Updated record in data"
 *           },
 *           "400": {
 *             "description": "Invalid JSON, date, identifier or enum"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "ADMIN or ACADEMIC required; change temporary password first"
 *           },
 *           "404": {
 *             "description": "Record or referenced cohort/group not found"
 *           },
 *           "409": {
 *             "description": "Duplicate code, invalid calendar, or existing history conflict"
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const academic_yearsOpenApi = true;
