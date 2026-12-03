/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/academic-periods": {
 *       "get": {
 *         "tags": [
 *           "Academic Management"
 *         ],
 *         "summary": "List academic-periods with pagination",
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
 *           },
 *           {
 *             "in": "query",
 *             "name": "academicYearId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 2147483647
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "kind",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "SEMESTER",
 *                 "BLOCK3"
 *               ]
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "academicPeriodId",
 *             "required": false,
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1,
 *               "maximum": 2147483647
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
 *         "summary": "Create AcademicPeriod",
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
 *                 "$ref": "#/components/schemas/AcademicPeriodCreate"
 *               }
 *             }
 *           }
 *         },
 *         "responses": {
 *           "201": {
 *             "description": "Created record in data"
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
export const academic_periodsOpenApi = true;
