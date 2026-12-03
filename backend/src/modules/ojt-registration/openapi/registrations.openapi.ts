/**
 * @swagger
 * {
 *   "paths": {
 *     "/api/ojt-registrations": {
 *       "post": {
 *         "tags": [
 *           "OJT registration and handoff"
 *         ],
 *         "summary": "Student submits own application; ADMIN/ACADEMIC may submit on behalf",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [],
 *         "responses": {
 *           "201": {
 *             "description": "Success: {success:true,data:...}"
 *           },
 *           "400": {
 *             "description": "Invalid input"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Fixed role, ownership or window scope violation"
 *           },
 *           "404": {
 *             "description": "Record missing"
 *           },
 *           "409": {
 *             "description": "Invalid state, deadline, stale eligibility or replay conflict"
 *           },
 *           "422": {
 *             "description": "No eligible approved roster or handoff too large"
 *           }
 *         },
 *         "requestBody": {
 *           "required": true,
 *           "content": {
 *             "application/json": {
 *               "schema": {
 *                 "type": "object",
 *                 "additionalProperties": false,
 *                 "properties": {
 *                   "windowId": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "studentId": {
 *                     "type": "integer",
 *                     "minimum": 1
 *                   },
 *                   "application": {
 *                     "type": "object",
 *                     "additionalProperties": false,
 *                     "properties": {
 *                       "contactPhone": {
 *                         "type": "string",
 *                         "maxLength": 30
 *                       },
 *                       "contactEmail": {
 *                         "type": "string",
 *                         "maxLength": 100,
 *                         "format": "email"
 *                       },
 *                       "note": {
 *                         "type": "string",
 *                         "maxLength": 2000
 *                       }
 *                     }
 *                   }
 *                 },
 *                 "required": [
 *                   "windowId"
 *                 ]
 *               }
 *             }
 *           }
 *         }
 *       },
 *       "get": {
 *         "tags": [
 *           "OJT registration and handoff"
 *         ],
 *         "summary": "List applications: own student or academic staff; QHDN sees handed-off only",
 *         "security": [
 *           {
 *             "bearerAuth": []
 *           }
 *         ],
 *         "parameters": [
 *           {
 *             "in": "query",
 *             "name": "ojtSemesterId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "windowId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "studentId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "programId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "cohortId",
 *             "schema": {
 *               "type": "integer",
 *               "minimum": 1
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "groupCode",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "A",
 *                 "B",
 *                 "C",
 *                 "D"
 *               ]
 *             }
 *           },
 *           {
 *             "in": "query",
 *             "name": "status",
 *             "schema": {
 *               "type": "string",
 *               "enum": [
 *                 "SUBMITTED",
 *                 "APPROVED",
 *                 "REJECTED",
 *                 "HANDED_OFF"
 *               ]
 *             },
 *             "description": "Lọc theo trạng thái; bỏ trường này để xem tất cả."
 *           },
 *           {
 *             "in": "query",
 *             "name": "search",
 *             "schema": {
 *               "type": "string"
 *             }
 *           },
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
 *               "default": 20,
 *               "maximum": 100
 *             }
 *           }
 *         ],
 *         "responses": {
 *           "200": {
 *             "description": "Success: {success:true,data:...}"
 *           },
 *           "400": {
 *             "description": "Invalid input"
 *           },
 *           "401": {
 *             "description": "Authentication required"
 *           },
 *           "403": {
 *             "description": "Fixed role, ownership or window scope violation"
 *           },
 *           "404": {
 *             "description": "Record missing"
 *           },
 *           "409": {
 *             "description": "Invalid state, deadline, stale eligibility or replay conflict"
 *           },
 *           "422": {
 *             "description": "No eligible approved roster or handoff too large"
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 */
export const registrationsOpenApi = true;
