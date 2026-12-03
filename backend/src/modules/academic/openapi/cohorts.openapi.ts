/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/cohorts": {
 *       "get": {
 *         "tags": [
 *           "Academic Management"
 *         ],
 *         "summary": "List cohorts with pagination",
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
 *         "summary": "Create Cohort",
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
 *                 "$ref": "#/components/schemas/CohortCreate"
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
 *     },
 *     "/api/cohorts/{id}": {
 *       "patch": {
 *         "tags": [
 *           "Academic Management"
 *         ],
 *         "summary": "Partially update Cohort",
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
 *                 "$ref": "#/components/schemas/CohortPatch"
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
export const cohortsOpenApi = true;
